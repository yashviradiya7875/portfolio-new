import {
  AddEquation,
  CustomBlending,
  DepthTexture,
  DoubleSide,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  OneFactor,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  UnsignedIntType,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";

/**
 * SOFT LIGHT
 *
 * Real lamps, windows and screens are not points. Their light is gathered here
 * for a table top, once: from many places on each of them, every time with the
 * shadow of what stands on the table. The sum has soft edges, dark contacts
 * and the colour of each source, and costs nothing afterwards.
 */
/** Things on this layer throw shadows. */
export const CASTS = 1;

export type Glow = {
  /** Middle of the light, and the two halves of its sides. */
  at: Vector3;
  right: Vector3;
  up: Vector3;
  /** Which way it shines. Without it, it shines from far away in all directions. */
  towards?: Vector3;
  /** How much it gathers in the middle, 1 for a plain surface. */
  focus?: number;
  color: [number, number, number];
  /** Points on it that are measured. */
  points: number;
  fov: number;
};

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }
`;
const FRAGMENT = /* glsl */ `
uniform highp sampler2D uDepth;
uniform mat4 uEye;
uniform vec4 uField;
uniform vec3 uFrom, uTowards, uColor;
uniform float uFar, uStep, uFocus;
varying vec2 vUv;
void main() {
  vec3 p = vec3(uField.x + vUv.x * uField.z, 0.0, uField.y + vUv.y * uField.w);
  vec3 to = uFrom - p;
  float d = dot(to, to);
  vec3 l = to / sqrt(d);
  float light = max(l.y, 0.0) * (uFar > 0.5 ? 1.0 : pow(max(dot(-l, uTowards), 0.0), uFocus) * 1000.0 / d);
  vec4 q = uEye * vec4(p + l * 0.07, 1.0);
  vec3 s = q.xyz / q.w * 0.5 + 0.5;
  float seen = 1.0;
  if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0) {
    seen = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
      seen += step(s.z, texture2D(uDepth, s.xy + vec2(float(x), float(y)) * uStep).r);
    seen /= 9.0;
  }
  gl_FragColor = vec4(uColor * light * seen, 1.0);
}
`;

/** Evenly spread points between 0 and 1. */
const spread = (i: number, base: number) => {
  let [f, out] = [1, 0];
  for (let n = i + 1; n > 0; n = Math.floor(n / base)) out += (f /= base) * (n % base);
  return out;
};
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** `field`: x and z of the corner, width and depth, in the units of the scene. */
export function createSoftLight(
  renderer: WebGLRenderer,
  field: [number, number, number, number],
  compact: boolean,
) {
  const size = compact ? 512 : 1024;
  const target = new WebGLRenderTarget(size, Math.round((size * field[3]) / field[2]), {
    type: HalfFloatType,
    depthBuffer: false,
    minFilter: LinearFilter,
  });
  const depth = new DepthTexture(size, size, UnsignedIntType);
  depth.minFilter = depth.magFilter = NearestFilter;
  const shadow = new WebGLRenderTarget(size, size, { depthTexture: depth });
  const eye = new PerspectiveCamera(90, 1, 3, 320);
  eye.layers.set(CASTS);
  const solid = new MeshBasicMaterial({ side: DoubleSide, colorWrite: false });
  const uniforms = {
    uDepth: { value: depth },
    uEye: { value: new Matrix4() },
    uField: { value: field },
    uFrom: { value: new Vector3() },
    uTowards: { value: new Vector3() },
    uColor: { value: new Vector3() },
    uFar: { value: 0 },
    uFocus: { value: 1 },
    uStep: { value: 1.2 / size },
  };
  const sum = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });
  const quad = new Mesh(new PlaneGeometry(1, 1), sum);
  quad.frustumCulled = false;
  quad.layers.enable(CASTS);
  const stage = new Scene();
  stage.add(quad);
  const middle = new Vector3(field[0] + field[2] / 2, 0, field[1] + field[3] * 0.62);

  const measure = (scene: Scene, glow: Glow, i: number) => {
    const { at, right, up, towards, color, points } = glow;
    eye.fov = glow.fov;
    eye.updateProjectionMatrix();
    if (towards)
      eye.position
        .copy(at)
        .addScaledVector(right, spread(i, 2) * 2 - 1)
        .addScaledVector(up, spread(i, 3) * 2 - 1);
    else {
      // The whole room above the table, more of it from high up
      const y = Math.sqrt(0.06 + 0.94 * spread(i, 2));
      const a = spread(i, 3) * Math.PI * 2;
      const flat = Math.sqrt(1 - y * y);
      eye.position
        .set(Math.cos(a) * flat, y, Math.sin(a) * flat)
        .multiplyScalar(130)
        .add(middle);
    }
    eye.lookAt(middle);
    eye.updateMatrixWorld();
    const held = [scene.background, renderer.shadowMap.needsUpdate] as const;
    scene.background = null;
    scene.overrideMaterial = solid;
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(shadow);
    renderer.clear();
    renderer.render(scene, eye);
    scene.overrideMaterial = null;
    scene.background = held[0];
    renderer.shadowMap.needsUpdate = held[1];
    uniforms.uEye.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
    uniforms.uFrom.value.copy(eye.position);
    uniforms.uFar.value = towards ? 0 : 1;
    uniforms.uFocus.value = glow.focus ?? 1;
    if (towards) uniforms.uTowards.value.copy(towards);
    uniforms.uColor.value.fromArray(color).multiplyScalar(1 / points);
    renderer.setRenderTarget(target);
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(stage, eye);
    renderer.autoClear = auto;
  };
  const jobs = (glows: Glow[]) =>
    glows.flatMap((glow) => Array.from({ length: glow.points }, (_, i) => [glow, i] as const));
  const begin = () => {
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
  };

  return {
    texture: target.texture,
    /** All at once, for a change that cannot wait. */
    now(scene: Scene, glows: Glow[]) {
      const held = renderer.getRenderTarget();
      begin();
      jobs(glows).forEach(([glow, i]) => measure(scene, glow, i));
      renderer.setRenderTarget(held);
    },
    /** In small portions, so that the page never waits. */
    async slowly(scene: Scene, glows: Glow[]) {
      begin();
      renderer.setRenderTarget(null);
      for (const [n, [glow, i]] of jobs(glows).entries()) {
        const held = renderer.getRenderTarget();
        measure(scene, glow, i);
        renderer.setRenderTarget(held);
        if (n % 3 === 2) await pause();
      }
    },
    dispose() {
      [target, shadow].forEach((t) => t.dispose());
      depth.dispose();
      quad.geometry.dispose();
      sum.dispose();
      solid.dispose();
    },
  };
}
