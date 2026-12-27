import {
  AdditiveBlending,
  BackSide,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from "three";
import { bakeReflections } from "../studio";
import { loadPicture } from "./pictures";
import { createDesk } from "./desk";
import { loadParts } from "./parts";

/**
 * THE CAMERA
 *
 * The way into the photographs is through a lens. An old camera wakes up: its
 * barrel slides out, the focus lever swings, a dial clicks, the button goes
 * down and the aperture opens on the road.
 *
 * The model is "Vintage Leica Camera" by geralt0033, CC BY 4.0, packed by
 * scripts/camera.mjs. Glass, aperture and movement are made here. The lens axis
 * is the origin, the aperture stands at z = 0.
 */
/** Radius of the open aperture, and of the tube around it. */
const IRIS = 0.29;
const TUBE = 0.333;
/** The camera stands at an angle on the desk. We walk around to its front. */
const TURNED = 0.62;

const IRIS_VERTEX = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
/* Ten curved blades around a hole that shows the road. */
const IRIS_FRAGMENT = /* glsl */ `
uniform float uShare;
uniform sampler2D uWorld;
uniform vec2 uScreen, uOffset;
uniform float uOpen;
varying vec2 vP;
void main() {
  vec2 p = vP / ${IRIS.toFixed(3)};
  float r = length(p);
  float turn = uOpen * 1.15;
  float hole = mix(0.06, 1.12, uOpen);
  vec3 world = texture2D(uWorld, (gl_FragCoord.xy - uOffset) / uScreen * uShare).rgb;
  // Glass gathers a little darkness at its rim.
  world *= mix(0.35, 1.0, smoothstep(1.14, 0.72, r));
  // Well inside the opening there is no blade to look for.
  if (r < hole * 0.88) { gl_FragColor = vec4(world, 1.0); return; }
  float best = -9.0, second = -9.0, which = 0.0;
  for (int i = 0; i < 10; i++) {
    float a = float(i) * 0.628319 + turn;
    // The edge of a blade is part of a large circle.
    float e = length(p + vec2(cos(a), sin(a)) * 2.6) - 2.6;
    if (e > best) { second = best; best = e; which = float(i); }
    else if (e > second) second = e;
  }
  float soft = fwidth(best) * 1.2 + 1e-4;
  float inside = smoothstep(soft, -soft, best - hole);
  float a = which * 0.628319 + turn;
  // Brushed steel, oiled and dark: the sheen follows each blade.
  float sheen = abs(dot(normalize(p + 1e-4), vec2(-sin(a), cos(a))));
  float brush = fract(sin(floor(dot(p, vec2(cos(a), sin(a))) * 160.0) * 91.7) * 4375.5);
  vec3 blade = vec3(0.020, 0.021, 0.023) + 0.11 * smoothstep(0.5, 0.0, sheen) * vec3(1.0, 0.95, 0.86) * (0.8 + 0.3 * brush);
  blade += 0.2 * smoothstep(0.03, 0.0, best - hole) * vec3(1.0, 0.94, 0.84);
  blade *= 0.3 + 0.7 * smoothstep(0.0, 0.07, best - second);
  blade *= smoothstep(1.16, 0.5, r);
  gl_FragColor = vec4(mix(blade, world, inside), 1.0);
}
`;

const GLASS_VERTEX = /* glsl */ `
varying vec3 vN, vV;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - p.xyz);
  gl_Position = projectionMatrix * viewMatrix * p;
}
`;
/* Coated glass. Every surface inside a lens mirrors the room once more. */
const GLASS_FRAGMENT = /* glsl */ `
uniform samplerCube uRoom;
uniform float uFade;
varying vec3 vN, vV;
vec3 room(vec3 bend, float lod) {
  return min(textureLod(uRoom, reflect(-vV, normalize(vN * bend)), lod).rgb, vec3(9.0));
}
void main() {
  float f = pow(1.0 - max(dot(normalize(vN), vV), 0.0), 3.0);
  vec3 c = room(vec3(1.0), 1.0) * mix(vec3(0.060, 0.046, 0.115), vec3(0.24, 0.20, 0.30), f);
  c += room(vec3(-0.72, -0.72, 1.0), 2.0) * vec3(0.018, 0.052, 0.040);
  c += room(vec3(0.42, 0.42, 1.0), 2.0) * vec3(0.072, 0.040, 0.014);
  c += room(vec3(-1.5, -1.5, 1.0), 3.0) * vec3(0.034, 0.014, 0.036);
  gl_FragColor = vec4(c * uFade, 1.0);
}
`;

const BACK_VERTEX = /* glsl */ `
void main() { gl_Position = vec4(position.xy * 2.0, 0.9999, 1.0); }
`;
/* The desk as desk.ts has drawn it. */
const BACK_FRAGMENT = /* glsl */ `
uniform sampler2D uDesk;
uniform vec2 uScreen, uOffset;
void main() { gl_FragColor = vec4(texture2D(uDesk, (gl_FragCoord.xy - uOffset) / uScreen).rgb, 1.0); }
`;
const PARTS = ["body", "barrel", "lever", "dial", "button", "wind"] as const;
type Part = (typeof PARTS)[number];
/** Vertical axes of the knobs, x and z. */
const PIVOT: Partial<Record<Part, [number, number]>> = { dial: [-1.061, -1.661], wind: [-2.262, -1.667] };

/**
 * What polished metal shows: a real room at night, scanned by Poly Haven, with
 * the large lamp of the desk on the left, a cold window behind and a dim wall
 * of light above.
 */
function lightTable(renderer: WebGLRenderer, room: Texture) {
  const scene = new Scene();
  const ball = new SphereGeometry(20, 32, 24);
  const material = new ShaderMaterial({
    side: BackSide,
    uniforms: { uRoom: { value: room } },
    vertexShader:
      "varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform sampler2D uRoom;
      varying vec3 vD;
      float box(vec3 d, vec3 to, vec2 size, float soft) {
        vec3 z = normalize(to), x = normalize(cross(vec3(0.0, 1.0, 0.0), z)), y = cross(z, x);
        vec2 q = abs(vec2(dot(d, x), dot(d, y)) / max(dot(d, z), 0.001)) - size;
        float e = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        return step(0.0, dot(d, z)) * smoothstep(soft, -soft * 0.4, e);
      }
      void main() {
        vec3 d = normalize(vD);
        // Light without limit was folded into 0..1 by scripts/desk.mjs.
        vec3 q = textureLod(uRoom, vec2(atan(d.z, d.x) / 6.2831853 + 0.5, acos(clamp(d.y, -1.0, 1.0)) / 3.1415927), 0.0).rgb;
        q *= q;
        q = min(q / max(1.0 - q, 0.02), vec3(30.0));
        vec3 c = mix(vec3(dot(q, vec3(0.3, 0.6, 0.1))), q, 0.42) * 0.42;
        // Below lies the dark table.
        c *= mix(vec3(0.16, 0.11, 0.08), vec3(1.0), smoothstep(-0.25, 0.05, d.y));
        c += vec3(1.0, 0.76, 0.52) * 7.0 * box(d, vec3(-0.85, 0.72, 0.42), vec2(0.34, 0.34), 0.10);
        c += vec3(1.0, 0.90, 0.80) * 1.5 * box(d, vec3(-0.5, 0.42, 0.95), vec2(0.20, 0.62), 0.22);
        c += vec3(1.0, 0.95, 0.90) * 1.3 * box(d, vec3(0.1, 1.0, 0.1), vec2(0.8, 0.2), 0.2);
        c += vec3(0.42, 0.62, 1.0) * 2.4 * box(d, vec3(0.5, 0.34, -0.85), vec2(0.5, 0.30), 0.10);
        gl_FragColor = vec4(max(c, 0.0), 1.0);
      }`,
  });
  scene.add(new Mesh(ball, material));
  const { target } = bakeReflections(renderer, scene, 256);
  ball.dispose();
  material.dispose();
  return target;
}

export async function createLens(renderer: WebGLRenderer, compact: boolean, world: Texture) {
  const size = compact ? "-small" : "";
  const picture = async (name: string, colour = false) => {
    const { texture } = await loadPicture(renderer, `/ride/camera-${name}.webp`, {
      prepare: (t) => {
        t.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
        t.anisotropy = 8;
      },
    });
    return texture;
  };
  const [{ parts, range }, map, normalMap, surface, night] = await Promise.all([
    loadParts<Part>("/ride/camera.bin.gz"),
    picture(`color${size}`, true),
    picture(`normal${size}`),
    picture("surface"),
    loadPicture(renderer, "/ride/room.webp").then(({ texture }) => texture),
  ]);

  const scene = new Scene();
  const studio = lightTable(renderer, night);
  night.dispose();
  scene.environment = studio.texture;
  scene.environmentIntensity = 1.2;
  const camera = new PerspectiveCamera(32, 1, 0.02, 60);

  const key = new DirectionalLight(0xffcf9c, 6);
  key.position.set(-5.2, 5, 1);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(compact ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 16 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 4;
  key.shadow.autoUpdate = false;
  const edge = new DirectionalLight(0x9dbcff, 3.2);
  edge.position.set(4, 3.4, -5);
  scene.add(key, edge);

  const metal = new MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new Vector2(0.85, 0.85),
    roughnessMap: surface,
    metalnessMap: surface,
    roughness: 1,
    metalness: 1,
    side: DoubleSide,
  });
  /** What stands on the table. Its origin is the lens axis. */
  const device = new Group();
  scene.add(device);
  const groups = {} as Record<Part, Object3D>;
  parts.forEach((geometry, name) => {
    const mesh = new Mesh(geometry, metal);
    mesh.scale.setScalar(range);
    mesh.castShadow = mesh.receiveShadow = true;
    const group = new Group();
    const [x, z] = PIVOT[name] ?? [0, 0];
    group.position.set(x, 0, z);
    mesh.position.set(-x, 0, -z);
    group.add(mesh);
    groups[name] = group;
    device.add(group);
  });

  // The optics move with the barrel.
  /** Part of the picture behind the lens that is in use. */
  const share = { value: 1 };
  const irisUniforms = {
    uShare: share,
    uWorld: { value: world },
    uScreen: { value: new Vector2(1, 1) },
    uOffset: { value: new Vector2(0, 0) },
    uOpen: { value: 0 },
  };
  const iris = new ShaderMaterial({
    uniforms: irisUniforms,
    vertexShader: IRIS_VERTEX,
    fragmentShader: IRIS_FRAGMENT,
  });
  const matte = new MeshStandardMaterial({
    color: 0x070707,
    roughness: 0.55,
    metalness: 0.4,
    side: DoubleSide,
  });
  const glassUniforms = { uFade: { value: 1 }, uRoom: { value: studio.texture } };
  const glass = new ShaderMaterial({
    uniforms: glassUniforms,
    vertexShader: GLASS_VERTEX,
    fragmentShader: GLASS_FRAGMENT,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const ribs: Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    // Fine steps that keep stray light away from the film
    const z = (i / 14) * 0.27;
    const r = IRIS + 0.012 + (TUBE - IRIS - 0.012) * (i / 14);
    ribs.push(new Vector2(r, z), new Vector2(r + 0.004, z + 0.004));
  }
  const barrel = [
    new Mesh(new PlaneGeometry(TUBE * 2.04, TUBE * 2.04), iris),
    new Mesh(new LatheGeometry(ribs, 96), matte),
    new Mesh(new SphereGeometry(0.55, 72, 24, 0, Math.PI * 2, 0, 0.651), glass),
  ];
  barrel[1].rotation.x = barrel[2].rotation.x = Math.PI / 2;
  barrel[2].position.z = -0.172;
  barrel[2].renderOrder = 5;
  groups.barrel.add(...barrel);

  // The desk only knows the outline of the camera, in centimetres.
  const FOOT = -1.262;
  /** Leads from the centimetres of the desk to the camera that stands on it. */
  const onDesk = new Matrix4()
    .makeTranslation(0, FOOT, 0)
    .multiply(new Matrix4().makeRotationY(TURNED))
    .scale(new Vector3(0.36, 0.36, 0.36));
  const place = new Matrix4();
  const guest = new Group();
  guest.matrixAutoUpdate = false;
  guest.matrix.copy(onDesk).invert();
  guest.matrixWorldNeedsUpdate = true;
  const dull = new MeshStandardMaterial({ map, roughness: 0.5, metalness: 0.35, side: DoubleSide });
  const twins = PARTS.map((name) => {
    const twin = new Group();
    const mesh = new Mesh(parts.get(name)!, dull);
    mesh.scale.setScalar(range);
    mesh.position.copy(groups[name].children[0].position);
    twin.position.copy(groups[name].position);
    twin.add(mesh);
    guest.add(twin);
    return [groups[name], twin] as const;
  });
  const desk = await createDesk(renderer, compact, studio.texture, guest);
  const deskUniforms = {
    uDesk: { value: desk.texture },
    uScreen: irisUniforms.uScreen,
    uOffset: irisUniforms.uOffset,
  };
  const room = new ShaderMaterial({
    uniforms: deskUniforms,
    vertexShader: BACK_VERTEX,
    fragmentShader: BACK_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  const back = new Mesh(new PlaneGeometry(1, 1), room);
  back.frustumCulled = false;
  back.renderOrder = -1;
  scene.add(back);
  scene.background = new Color(0x080706);

  const part = (t: number, a: number, b: number) => {
    const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return x * x * x * (x * (x * 6 - 15) + 10);
  };
  let approach = 0;

  return {
    scene,
    camera,
    share,
    desk,
    /** The desk behind the camera, drawn before the camera itself. */
    draw(time: number, screen: Vector2) {
      if (!back.visible) return;
      place.multiplyMatrices(device.matrixWorld, onDesk);
      desk.render(camera, place, screen.x, screen.y, time, approach);
    },
    /** t runs from the whole camera to the far side of its lens. */
    pose(
      t: number,
      time: number,
      lean: { x: number; y: number },
      aspect: number,
      screen: Vector2,
      offset: Vector2,
    ) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      const wide = aspect > 1;
      const face = part(t, 0.1, 0.5);
      const settle = 1 - face;
      const dive = part(t, 0.4, 1);
      const small = wide ? Math.min(0.52, aspect * 0.34) : aspect * 0.89;

      // Mechanics: every movement is one a hand would make.
      const out = part(t, 0.04, 0.36);
      groups.barrel.position.z = (out - 1) * 0.66;
      groups.barrel.rotation.z = (1 - part(t, 0.16, 0.44)) * -0.9;
      groups.lever.rotation.z = (1 - part(t, 0.2, 0.46)) * -1.15;
      const clicks = part(t, 0.12, 0.34) * 5;
      groups.dial.rotation.y = (Math.floor(clicks) + part(clicks % 1, 0.55, 1)) * 0.42;
      groups.wind.rotation.y = -part(t, 0.02, 0.24) * 2.6;
      const press = part(t, 0.46, 0.5) * (1 - part(t, 0.52, 0.58));
      groups.button.position.y = -0.075 * press;
      // Up close neither the shadow nor the desk can be seen changing.
      key.shadow.needsUpdate = t < 0.6;
      back.visible = t < 0.72;
      barrel[2].visible = t < 0.89;
      twins.forEach(([from, to]) => {
        to.position.copy(from.position);
        to.rotation.copy(from.rotation);
      });

      device.scale.setScalar(small);
      device.rotation.set(
        (0.17 + lean.y) * settle,
        (-TURNED + lean.x + Math.sin(time * 0.22) * 0.05) * settle,
        0,
      );
      // Beside the title on wide screens, below it on tall ones.
      device.position.set(
        (wide ? 1.24 * Math.min(1, aspect / 1.6) : -0.15) * settle,
        (wide ? -0.36 : -0.42) * settle,
        0,
      );

      // The camera moves in, evenly to the eye, until the opening fills the screen.
      const half = Math.tan((16 * Math.PI) / 180) * Math.hypot(1, aspect);
      const reach = (IRIS * small * 0.96) / half;
      const start = 7;
      camera.position.set(0, 0, start * (reach / start) ** dive);

      // Closed for the blink of an exposure, then open all the way.
      const blink = part(t, 0.5, 0.53) * (1 - part(t, 0.53, 0.57));
      irisUniforms.uOpen.value = Math.max(0.12 * part(t, 0.2, 0.46) * (1 - blink), part(t, 0.56, 0.86));
      irisUniforms.uScreen.value.copy(screen);
      irisUniforms.uOffset.value.copy(offset);
      glassUniforms.uFade.value = 1 - part(t, 0.62, 0.9);

      camera.updateMatrixWorld();
      device.updateMatrixWorld();
      approach = dive;
      // Up close the metal sinks into the dark and leaves the opening.
      const dim = 1 - part(t, 0.5, 0.71) * 0.88;
      scene.environmentIntensity = 1.2 * dim;
      key.intensity = 6 * dim;
      edge.intensity = 3.2 * dim;
    },
    dispose() {
      parts.forEach((g) => g.dispose());
      [...barrel, back].forEach((m) => m.geometry.dispose());
      [metal, dull, iris, matte, glass, room].forEach((m) => m.dispose());
      [map, normalMap, surface].forEach((t) => t.dispose());
      studio.dispose();
      desk.dispose();
      key.dispose();
    },
  };
}
