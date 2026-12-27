import {
  BufferAttribute,
  CanvasTexture,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  Vector3,
  type Texture,
} from "three";

/**
 * THE CHARACTER
 *
 * Two moments from the character sheet, set in zeros and ones: looking up, and
 * a profile drawn by light. Each is a relief with measured depth. Small digits describe the eyes, large ones the linen, the way a
 * typesetter would do it. Where the picture ends, digits stream away.
 *
 * public/portrait/<name>.webp holds tone, depth and outline, one above the
 * other. <name>.bin holds the place and size of every digit.
 */
const GLYPHS = "01";
const HEIGHT_TO_WIDTH = 0.64;

export function glyphAtlas() {
  const w = 40;
  const h = 64;
  const canvas = document.createElement("canvas");
  canvas.width = w * GLYPHS.length;
  canvas.height = h;
  const c = canvas.getContext("2d")!;
  const family =
    getComputedStyle(document.documentElement).getPropertyValue("--font-geist-mono") || "monospace";
  c.font = `700 86px ${family}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#fff";
  [...GLYPHS].forEach((g, i) => {
    // Condensed, so that a digit fills its cell and carries more light.
    c.setTransform(0.76, 0, 0, 1, (i + 0.5) * w, h * 0.54);
    c.fillText(g, 0, 0);
  });
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

const SHARED = /* glsl */ `
uniform sampler2D uSheet;
uniform vec2 uFrame, uEye;
uniform float uPresence, uReveal, uDim, uTime, uDepth;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
/* The sheet is three pictures high. The margin keeps them from mixing. */
float sheet(vec2 uv, float part) {
  vec2 at = clamp(uv, vec2(0.002), vec2(0.998));
  return texture2D(uSheet, vec2(at.x, 1.0 - (part + at.y) / 3.0)).r;
}
vec3 relief(vec2 uv, float depth) {
  return vec3((uv.x - 0.5) * uFrame.x, 0.5 - uv.y, (depth - 0.55) * uDepth);
}
/* 0 = somewhere in space, 1 = in place. Arrives from the eyes outwards and
   leaves from the back of the head, like a thought. */
float arrival(vec2 uv, float chance) {
  float ring = length((uv - uEye) * uFrame);
  float born = clamp((uReveal * 2.0 - ring - chance * 0.35) / 0.65, 0.0, 1.0);
  float stays = clamp((uPresence * 2.05 - uv.x * 0.7 - chance * 0.35), 0.0, 1.0);
  float t = min(born, stays);
  return t * t * (3.0 - 2.0 * t);
}
/* The lamp follows the pointer. It only shades what the photograph shows. */
uniform vec3 uKeyDir;
float lamp(vec2 uv) {
  float e = 0.011;
  float dx = sheet(uv + vec2(e / uFrame.x, 0.0), 1.0) - sheet(uv - vec2(e / uFrame.x, 0.0), 1.0);
  float dy = sheet(uv - vec2(0.0, e), 1.0) - sheet(uv + vec2(0.0, e), 1.0);
  vec3 n = normalize(vec3(-dx * uDepth, -dy * uDepth, 2.0 * e));
  return 0.62 + 0.62 * max(dot(n, normalize(uKeyDir)), 0.0);
}
`;

const DIGIT_VERTEX = /* glsl */ `
${SHARED}
attribute vec4 aCell; /* centre, depth, height */
attribute float aLoose;
uniform vec2 uPointer;
uniform float uLens, uSpace;
varying vec2 vUv, vGlyph;
varying float vAlpha, vLight, vLoose;
void main() {
  vec2 seed = aCell.xy * vec2(311.0, 173.0) + aLoose * 9.0;
  float chance = hash(seed);
  float t = arrival(aCell.xy, chance);
  vec3 at = relief(aCell.xy, aCell.z);
  float near = uLens * smoothstep(0.15, 0.0, distance(at.xy, uPointer)) * (1.0 - aLoose);

  // Leaving digits rise in lanes, so they never drift across the words.
  float gone = (1.0 - t) * (1.0 - t);
  float lane = hash(vec2(floor(aCell.x * 60.0), 4.0));
  at += vec3((chance - 0.5) * 0.16 + sin(uTime * 0.4 + chance * 20.0) * 0.02, 0.25 + 1.1 * lane + chance * 0.5, (chance - 0.4) * 0.8) * gone;

  // A few never settle. They run in a loop from the back of the head.
  float run = fract(chance * 7.0 + uTime * (0.025 + 0.03 * lane));
  at += aLoose * vec3(run * (0.06 + 0.14 * lane), run * (0.04 + 0.16 * chance), -run * 0.25);
  at.z += near * 0.03;

  vec2 size = vec2(uSpace, 1.0) * aCell.w;
  vec2 corner = (position.xy - 0.5) * size * (1.0 + near * 0.2);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at + vec3(corner, 0.004), 1.0);

  float tick = floor(uTime * (0.12 + chance * 0.5 + near * 5.0) + chance * 40.0);
  vGlyph = vec2((step(0.5, hash(seed + tick * 0.37)) + position.x) * 0.5, position.y);
  vUv = aCell.xy + (position.xy - 0.5) * vec2(size.x / uFrame.x, -size.y);
  vLight = lamp(aCell.xy) + near * 0.3;
  vLoose = aLoose;
  vAlpha = smoothstep(0.02, 0.5, t) * mix(1.0, smoothstep(0.0, 0.15, run) * (1.0 - run) * 0.5, aLoose);
  if (vAlpha < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const DIGIT_FRAGMENT = /* glsl */ `
${SHARED}
uniform sampler2D uGlyphs;
uniform vec3 uInk;
varying vec2 vUv, vGlyph;
varying float vAlpha, vLight, vLoose;
void main() {
  float ink = smoothstep(0.12, 0.6, texture2D(uGlyphs, vGlyph).a);
  float tone = mix(sheet(vUv, 0.0), 0.5, vLoose);
  // Digits are thin, so they burn brighter than the surface they describe.
  float c = min(tone * vLight * 1.45 + 0.02, 1.0) * uDim;
  float a = ink * vAlpha * mix(smoothstep(0.0, 0.5, sheet(vUv, 2.0)), 1.0, vLoose);
  gl_FragColor = vec4(uInk * c * a, a);
}
`;

/* The surface under the digits: barely there, it holds features together. */
const BODY_VERTEX = /* glsl */ `
${SHARED}
varying vec2 vUv;
varying float vLight;
void main() {
  vUv = vec2(uv.x, 1.0 - uv.y);
  vLight = lamp(vUv);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(relief(vUv, sheet(vUv, 1.0)), 1.0);
}
`;
const BODY_FRAGMENT = /* glsl */ `
${SHARED}
uniform vec3 uInk;
varying vec2 vUv;
varying float vLight;
void main() {
  vec2 cell = floor(vUv * uFrame * vec2(104.0 / 0.64, 104.0));
  float t = arrival(vUv, hash(cell));
  float a = smoothstep(0.75, 1.0, t) * sheet(vUv, 2.0);
  if (a < 0.01) discard;
  float c = sheet(vUv, 0.0) * vLight * 0.42 * uDim;
  gl_FragColor = vec4(uInk * c * a, a);
}
`;

const MOMENTS = {
  /** I see possibilities. */
  up: { eye: [0.44, 0.29], ink: [1, 0.985, 0.955], depth: 0.24 },
  /** Still exploring: only the edge of the light. */
  edge: { eye: [0.22, 0.43], ink: [1, 0.975, 0.93], depth: 0.28 },
} as const;
export type Moment = keyof typeof MOMENTS;

async function createMoment(name: Moment, compact: boolean, glyphs: Texture) {
  const [sheet, file] = await Promise.all([
    new TextureLoader().loadAsync(`/portrait/${name}.webp`),
    fetch(`/portrait/${name}${compact ? "-s" : ""}.bin`).then((r) => {
      if (!r.ok) throw new Error("The portrait is missing");
      return r.arrayBuffer();
    }),
  ]);
  sheet.generateMipmaps = false;
  sheet.minFilter = LinearFilter;

  const { eye, ink, depth } = MOMENTS[name];
  const data = new Uint16Array(file);
  const [base, width, height, count] = data;
  const loose = (compact ? 90 : 220) * (name === "up" ? 1 : 0.4);
  const cells = new Float32Array((count + loose) * 4);
  const free = new Float32Array(count + loose);
  // The digits nearest the back of the head are the ones that break away.
  const back: number[] = [];
  for (let i = 0; i < count; i++) {
    const from = 4 + i * 4;
    cells[i * 4] = data[from] / 65535;
    cells[i * 4 + 1] = data[from + 1] / 65535;
    cells[i * 4 + 2] = data[from + 2] / 65535;
    cells[i * 4 + 3] = 1 / base / 2 ** data[from + 3];
    if (cells[i * 4] > 0.7 && cells[i * 4 + 1] < 0.8) back.push(i);
  }
  for (let k = 0; k < loose; k++) {
    const source = back[Math.floor(((k + 0.5) / loose) * back.length)] ?? 0;
    cells.copyWithin((count + k) * 4, source * 4, source * 4 + 4);
    cells[(count + k) * 4 + 3] = 1 / base / (k % 5 ? 4 : 2);
    free[count + k] = 1;
  }
  const quad = new InstancedBufferGeometry();
  quad.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  quad.setIndex(new BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
  quad.setAttribute("aCell", new InstancedBufferAttribute(cells, 4));
  quad.setAttribute("aLoose", new InstancedBufferAttribute(free, 1));
  quad.instanceCount = count + loose;

  const uniforms = {
    uSheet: { value: sheet },
    uGlyphs: { value: glyphs },
    uFrame: { value: new Vector2(width / height, 1) },
    uEye: { value: new Vector2(...eye) },
    uInk: { value: new Vector3(...ink) },
    uDepth: { value: depth },
    uSpace: { value: HEIGHT_TO_WIDTH },
    uPointer: { value: new Vector2(-2, -2) },
    uKeyDir: { value: new Vector3(-0.7, 0.5, 0.65) },
    uPresence: { value: 0 },
    uReveal: { value: 1 },
    uLens: { value: 0 },
    uTime: { value: 0 },
    uDim: { value: 1 },
  };
  const surface = { uniforms, transparent: true, premultipliedAlpha: true };
  const body = new Mesh(
    new PlaneGeometry(1, 1, compact ? 60 : 110, compact ? 80 : 150),
    new ShaderMaterial({ ...surface, vertexShader: BODY_VERTEX, fragmentShader: BODY_FRAGMENT }),
  );
  body.renderOrder = 5;
  // Always in front of the metal, whatever the two are doing.
  body.onBeforeRender = (renderer) => renderer.clearDepth();
  const digits = new Mesh(
    quad,
    new ShaderMaterial({
      ...surface,
      depthWrite: false,
      depthTest: false,
      vertexShader: DIGIT_VERTEX,
      fragmentShader: DIGIT_FRAGMENT,
    }),
  );
  digits.renderOrder = 6;
  body.frustumCulled = digits.frustumCulled = false;

  // One unit tall. The scene scales it to the height of the screen.
  const mesh = new Group();
  mesh.visible = false;
  mesh.add(body, digits);
  return { name, mesh, uniforms, sheet, parts: [body, digits] };
}

export type Portrait = Awaited<ReturnType<typeof createPortrait>>;

export async function createPortrait(compact: boolean) {
  const glyphs = glyphAtlas();
  const names = Object.keys(MOMENTS) as Moment[];
  const moments = await Promise.all(names.map((name) => createMoment(name, compact, glyphs)));
  const mesh = new Group();
  mesh.add(...moments.map((m) => m.mesh));
  return {
    mesh,
    moments,
    textures: [glyphs, ...moments.map((m) => m.sheet)] as Texture[],
    dispose() {
      moments.forEach((m) => {
        m.parts.forEach((part) => {
          part.geometry.dispose();
          part.material.dispose();
        });
        m.sheet.dispose();
      });
      glyphs.dispose();
    },
  };
}
