import { BoxGeometry, Group, Mesh, ShaderMaterial, type Texture, Vector2, type Vector3 } from "three";

/**
 * THE PRINTS
 *
 * Every photograph stands in the grass as a large framed print on two steel
 * posts: whole, sharp and in its own colours. It turns a little towards
 * whoever rides past, and its varnish catches the sky on the way.
 */
type Shared = Record<"uLow" | "uTop", { value: Vector3 }> & { uNight: { value: number } };

const VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vSide, vFacing;
void main() {
  vUv = uv;
  vSide = normal;
  vFacing = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const BOARD = /* glsl */ `
uniform sampler2D uColor;
uniform vec2 uSize;
uniform vec3 uLow, uTop;
uniform float uBorder, uLight, uSheen, uNight, uShown;
varying vec2 vUv;
varying vec3 vSide, vFacing;
void main() {
  vec3 metal = mix(uTop, uLow, 0.35) * 0.16 + 0.025;
  if (vSide.z < 0.5) {
    // The edge of the frame, lit by the sky it faces
    float lit = 0.6 + 0.9 * max(vFacing.y, 0.0) + 0.5 * max(vFacing.z, 0.0);
    gl_FragColor = vec4(metal * lit * 1.6, 1.0);
    return;
  }
  vec2 m = vUv * uSize;
  vec2 to = min(m, uSize - m);
  float edge = min(to.x, to.y);
  float soft = max(fwidth(edge), 0.0001);
  float frame = uBorder * 0.3;
  vec2 at = (m - uBorder) / (uSize - uBorder * 2.0);
  // A little more detail than the graphics card would choose by itself
  vec3 photo = texture2D(uColor, clamp(at, 0.0, 1.0), -0.4).rgb;
  // The picture arrives in its frame a moment after the frame.
  photo = mix(uLow * 0.22, photo, uShown) * uLight;
  // Thick paper takes on the light of the hour. Its cut edge throws a shadow.
  vec3 paper = mix(vec3(0.955, 0.945, 0.92), uLow / max(max(uLow.r, uLow.g), max(uLow.b, 0.3)), 0.12) * mix(1.0, 0.8, uNight);
  float inner = edge - uBorder;
  paper *= 1.0 - 0.22 * smoothstep(uBorder * 0.14, 0.0, edge - frame) * step(frame, edge);
  photo *= 1.0 - 0.3 * exp(-max(uSize.y - uBorder - m.y, 0.0) / (uBorder * 0.16)) * step(0.0, inner);
  vec3 c = mix(paper, photo, smoothstep(-soft * 0.5, soft * 0.5, inner));
  // Bevelled metal: bright on top, dark below
  float bevel = 0.7 + 1.5 * step(uSize.y - m.y, frame) + 0.6 * smoothstep(frame * 0.5, 0.0, abs(edge - frame * 0.5));
  c = mix(metal * bevel, c, smoothstep(frame - soft * 0.5, frame + soft * 0.5, edge));
  // Varnish: a soft band of sky that travels over the print as it turns.
  float band = (m.x + m.y * 0.45) / (uSize.x + uSize.y * 0.45);
  float glint = exp(-pow((band - 0.5 - uSheen * 1.9) * 3.4, 2.0)) * smoothstep(0.12, 0.6, abs(uSheen));
  c += (uLow * 0.6 + 0.4) * glint * 0.13 * mix(1.0, 0.5, uNight);
  gl_FragColor = vec4(c, 1.0);
}
`;

const POST = /* glsl */ `
uniform vec3 uLow, uTop;
varying vec2 vUv;
varying vec3 vSide, vFacing;
void main() {
  // A round bar with the last light along one side, darker in the grass
  float x = vUv.x * 2.0 - 1.0;
  vec3 c = uTop * 0.1 + uLow * (0.1 + 0.5 * exp(-pow((x - 0.45) * 3.2, 2.0)));
  gl_FragColor = vec4(c * mix(0.45, 1.0, smoothstep(0.0, 0.3, vUv.y)) + 0.02, 1.0);
}
`;

const flat = { depthTest: false, depthWrite: false };
const THICK = 0.07;

export function createPrints(shared: Shared) {
  const box = new BoxGeometry(1, 1, 1);
  const steel = new ShaderMaterial({
    ...flat,
    transparent: true,
    uniforms: shared,
    vertexShader: VERTEX,
    fragmentShader: POST,
  });
  return {
    make(order: number) {
      const uniforms = {
        ...shared,
        uColor: { value: null as Texture | null },
        uSize: { value: new Vector2(1, 1) },
        uBorder: { value: 0.05 },
        uLight: { value: 1 },
        uSheen: { value: 0 },
        uShown: { value: 0 },
      };
      const board = new Mesh(
        box,
        new ShaderMaterial({
          ...flat,
          transparent: true,
          uniforms,
          vertexShader: VERTEX,
          fragmentShader: BOARD,
        }),
      );
      // Posts first, so a print always stands in front of all of them.
      board.renderOrder = 20 + order;
      const posts = [-1, 1].map(() => {
        const post = new Mesh(box, steel);
        post.renderOrder = 10;
        return post;
      });
      const stand = new Group();
      stand.add(...posts, board);
      stand.visible = false;
      return {
        stand,
        uniforms,
        /** Everything in world units; `ground` is measured from the middle of the print. */
        size(width: number, height: number, border: number, ground: number) {
          uniforms.uSize.value.set(width, height);
          uniforms.uBorder.value = border;
          board.scale.set(width, height, THICK);
          posts.forEach((post, i) => {
            const thin = 0.045;
            post.scale.set(thin, -ground, thin);
            post.position.set((i * 2 - 1) * (width / 2 - width * 0.14), ground / 2, -THICK);
          });
        },
        dispose: () => board.material.dispose(),
      };
    },
    dispose() {
      box.dispose();
      steel.dispose();
    },
  };
}
export type Print = ReturnType<ReturnType<typeof createPrints>["make"]>;
