import {
  AdditiveBlending,
  BufferAttribute,
  CanvasTexture,
  CylinderGeometry,
  DataTexture,
  Euler,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  MathUtils,
  Matrix3,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  RGBAFormat,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
  type Texture,
} from "three";

/**
 * HOW A THOUGHT TAKES SHAPE
 *
 * One swarm of zeros and ones acts out the four statements of the Mindset:
 *
 *   observe      noise, until a magnifier finds the pattern in it
 *   question     a question mark
 *   experiment   sphere, pyramid, ring: tried and dropped, then a cube that stays
 *   build        a light bulb, built from the socket up. It lights when it is done
 *
 * Between two statements the digits stream through the empty band that separates
 * them, so they never cross the words.
 */

const { damp, clamp, lerp, smoothstep } = MathUtils;

export const THOUGHTS = ["observe", "question", "experiment", "build"] as const;
const SCATTER = 0;
const FIELD = 1;
const QUESTION = 2;
const TRIES = [3, 4, 5, 6];
const BULB = 7;
const FORMS = 8;
const LENS = 0.52;

type Point = [x: number, y: number, z: number, light: number];

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/* ------------------------------------------------------------------ Forms */

/** Digits are taller than wide. Cell size for `count` digits on an area. */
const cellFor = (area: number, count: number) => {
  const w = Math.sqrt(area / count / 1.45);
  return [w, w * 1.45] as const;
};

function field(count: number): Point[] {
  const [w, h] = cellFor(2.7 * 1.9, count);
  const points: Point[] = [];
  for (let y = -0.95 + h / 2; y < 0.95; y += h)
    for (let x = -1.35 + w / 2; x < 1.35; x += w) points.push([x, y, 0, 1]);
  return points;
}

/** A glyph drawn flat, read back cell by cell and given a body. */
function question(count: number, family: string): Point[] {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.font = `600 300px ${family}`;
  c.textAlign = "center";
  const box = c.measureText("?");
  c.fillText("?", size / 2, (size + box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
  const { data } = c.getImageData(0, 0, size, size);
  const inside = (x: number, y: number) =>
    data[
      (clamp(Math.round((0.5 - y / 2.3) * size), 0, 255) * size +
        clamp(Math.round((x / 2.3 + 0.5) * size), 0, 255)) *
        4 +
        3
    ] > 120;
  let ink = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 120) ink++;
  const layers = 7;
  const [w, h] = cellFor((ink / (size * size)) * 2.3 * 2.3 * layers, count);
  const points: Point[] = [];
  for (let l = 0; l < layers; l++)
    for (let y = -1.15; y < 1.15; y += h)
      for (let x = -1.15; x < 1.15; x += w)
        if (inside(x, y)) {
          // The outline of every layer is brighter than its filling.
          const edge = !inside(x - w, y) || !inside(x + w, y) || !inside(x, y - h) || !inside(x, y + h);
          points.push([x, y, (l / (layers - 1) - 0.5) * 0.5, l === layers - 1 ? 1.05 : edge ? 0.7 : 0.16]);
        }
  return points;
}

function sphere(count: number): Point[] {
  const r = 0.9;
  const [w, h] = cellFor(4 * Math.PI * r * r, count);
  const rows = Math.round((Math.PI * r) / h);
  const points: Point[] = [];
  for (let i = 0; i < rows; i++) {
    const a = ((i + 0.5) / rows) * Math.PI;
    const ring = Math.sin(a) * r;
    const n = Math.max(1, Math.round((ring * Math.PI * 2) / w));
    for (let j = 0; j < n; j++) {
      const b = (j / n) * Math.PI * 2;
      points.push([Math.cos(b) * ring, Math.cos(a) * r, Math.sin(b) * ring, i % 4 === 0 ? 1.15 : 0.7]);
    }
  }
  return points;
}

/** Fills flat faces, given as corner and two edges. Edges shine. */
function faces(
  list: Array<{ from: Vector3; u: Vector3; v: Vector3; triangle?: boolean }>,
  count: number,
): Point[] {
  const area = list.reduce((sum, f) => sum + f.u.clone().cross(f.v).length() * (f.triangle ? 0.5 : 1), 0);
  const [w, h] = cellFor(area, count);
  const points: Point[] = [];
  const p = new Vector3();
  for (const { from, u, v, triangle } of list) {
    const rows = Math.round(v.length() / h);
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const width = triangle ? 1 - t : 1;
      const n = Math.max(1, Math.round((u.length() * width) / w));
      for (let j = 0; j <= n; j++) {
        // Triangles narrow towards the middle of their base.
        const s = triangle ? t / 2 + (j / n) * width : j / n;
        p.copy(from).addScaledVector(u, s).addScaledVector(v, t);
        const rim = i === 0 || j === 0 || j === n || (!triangle && i === rows);
        points.push([p.x, p.y, p.z, rim ? 1.5 : 0.5]);
      }
    }
  }
  return points;
}

function pyramid(count: number): Point[] {
  const b = 0.88;
  const y = -0.68;
  const corners = [
    new Vector3(-b, y, b),
    new Vector3(b, y, b),
    new Vector3(b, y, -b),
    new Vector3(-b, y, -b),
  ];
  const top = new Vector3(0, 0.88, 0);
  return faces(
    corners.map((from, i) => {
      const u = corners[(i + 1) % 4].clone().sub(from);
      const middle = from.clone().addScaledVector(u, 0.5);
      return { from, u, v: top.clone().sub(middle), triangle: true };
    }),
    count,
  );
}

function cube(count: number): Point[] {
  const a = 0.64;
  const s = a * 2;
  const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);
  return faces(
    [
      { from: v3(-a, -a, a), u: v3(s, 0, 0), v: v3(0, s, 0) },
      { from: v3(-a, -a, -a), u: v3(s, 0, 0), v: v3(0, s, 0) },
      { from: v3(-a, -a, -a), u: v3(0, 0, s), v: v3(0, s, 0) },
      { from: v3(a, -a, -a), u: v3(0, 0, s), v: v3(0, s, 0) },
      { from: v3(-a, a, -a), u: v3(s, 0, 0), v: v3(0, 0, s) },
      { from: v3(-a, -a, -a), u: v3(s, 0, 0), v: v3(0, 0, s) },
    ],
    count,
  );
}

function ring(count: number): Point[] {
  const R = 0.64;
  const r = 0.27;
  const [w, h] = cellFor(4 * Math.PI * Math.PI * R * r, count);
  const rows = Math.round((Math.PI * 2 * r) / h);
  const lean = new Matrix4().makeRotationX(0.62);
  const points: Point[] = [];
  const p = new Vector3();
  for (let i = 0; i < rows; i++) {
    const a = (i / rows) * Math.PI * 2;
    const around = R + Math.cos(a) * r;
    const n = Math.round((around * Math.PI * 2) / w);
    for (let j = 0; j < n; j++) {
      const b = (j / n) * Math.PI * 2;
      p.set(Math.cos(b) * around, Math.sin(a) * r, Math.sin(b) * around).applyMatrix4(lean);
      points.push([p.x, p.y, p.z, i % 4 === 0 ? 1.25 : 0.65]);
    }
  }
  return points;
}

function bulb(count: number): Point[] {
  /** Radius at a height: glass, neck, thread, contact. */
  const radius = (y: number) => {
    if (y > 0.12) return Math.sqrt(Math.max(0, 0.68 ** 2 - (y - 0.32) ** 2));
    if (y > -0.45) return lerp(0.27, 0.65, smoothstep(y, -0.52, 0.2));
    if (y > -0.86) return 0.27 + 0.022 * Math.sin((y + 0.45) * 62);
    return Math.max(0.02, 0.2 - (-0.86 - y) * 1.5);
  };
  const points: Point[] = [];
  const filament = Math.round(count * 0.07);
  const [w, h] = cellFor(5.7, count - filament);
  for (let y = -0.97; y < 1; y += h) {
    const r = radius(y);
    const n = Math.max(1, Math.round((r * Math.PI * 2) / w));
    const metal = y < -0.45;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2;
      points.push([Math.cos(a) * r, y, Math.sin(a) * r, metal ? 0.95 : 0.42]);
    }
  }
  for (let i = 0; i < filament; i++) {
    const t = i / filament;
    if (t < 0.36) {
      // Two wires carry the coil. Light above 2 marks what will glow.
      const side = i % 2 ? 1 : -1;
      points.push([side * lerp(0.08, 0.24, t / 0.36), lerp(-0.45, 0.24, t / 0.36), 0, 1.2]);
    } else {
      const s = (t - 0.36) / 0.64;
      const a = s * Math.PI * 14;
      points.push([lerp(-0.24, 0.24, s), 0.27 + Math.sin(a) * 0.055, Math.cos(a) * 0.055, 3]);
    }
  }
  return points;
}

/** All forms in one texture: a row per form, a column per digit. */
function formTexture(count: number, family: string) {
  const random = seeded(23);
  const data = new Float32Array(count * FORMS * 4);
  const full = Math.floor(count * 0.93);
  const makers = [
    () => [] as Point[],
    () => field(count),
    () => question(full, family),
    () => sphere(full),
    () => pyramid(full),
    () => ring(full),
    () => cube(full),
    () => bulb(full),
  ];
  makers.forEach((make, form) => {
    const points = make();
    // Every digit gets a random part in every form, so changes look alive.
    for (let i = points.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [points[i], points[j]] = [points[j], points[i]];
    }
    for (let i = 0; i < count; i++) {
      // Digits without a part drift around the form.
      const a = random() * Math.PI * 2;
      const r = form === SCATTER ? 0.4 + random() * 1.2 : 0.95 + random() * 0.4;
      const dust: Point = [
        Math.cos(a) * r,
        Math.sin(a) * r,
        (random() - 0.5) * 1.2,
        form === FIELD ? 0 : 0.2,
      ];
      data.set(points[i] ?? dust, (form * count + i) * 4);
    }
  });
  const texture = new DataTexture(data, count, FORMS, RGBAFormat, FloatType);
  texture.needsUpdate = true;
  return texture;
}

/* ---------------------------------------------------------------- Shaders */

const VERTEX = /* glsl */ `
uniform highp sampler2D uForms;
uniform ivec2 uFormA, uFormB;
uniform vec2 uMorph;
uniform mat3 uTurnA, uTurnB;
uniform vec3 uPlaceA, uPlaceB;
uniform vec2 uSizes, uLens, uField;
uniform float uFlight, uStream, uHide, uTime, uLit;
attribute vec4 aChance;
varying vec2 vGlyph;
varying float vLight;

vec4 form(int row) { return texelFetch(uForms, ivec2(gl_InstanceID, row), 0); }

/* One stage: its two forms, the change between them, turned and lit. */
vec4 pose(ivec2 rows, float morph, mat3 turn, float seen, inout float size) {
  vec4 a = form(rows.x);
  float light = a.w;
  if (rows.x == ${FIELD}) {
    // Noise from afar. Under the glass: larger, calm, and a pattern.
    vec2 away = a.xy - uLens;
    float r = length(away) * 1.38;
    float under = step(r, ${LENS.toFixed(2)}) * seen;
    float ring = step(length(away), ${LENS.toFixed(2)}) * (1.0 - step(r, ${LENS.toFixed(2)})) * seen;
    vec2 q = a.xy * vec2(1.0, 0.8) + vec2(0.12, -0.05);
    float ridge = sin(length(q + 0.09 * sin(q.yx * 5.0)) * 42.0 + atan(q.y, q.x) * 1.0);
    float pattern = smoothstep(-0.15, 0.35, ridge);
    vec2 stray = (aChance.xy - 0.5) * 0.05 + 0.012 * sin(uTime * 0.7 + aChance.yx * 40.0);
    a.xy += mix(stray, away * 0.38, under);
    a.z = mix(0.07 * sin(a.x * 3.0 + uTime * 0.6) * cos(a.y * 3.4 - uTime * 0.4), 0.12, under);
    float noise = 0.16 + 0.4 * aChance.z * aChance.z;
    light = a.w * mix(noise, 0.14 + 1.15 * pattern, under);
    size *= mix(1.0, 1.42, under) * (1.0 - ring);
  } else if (rows.x != rows.y) {
    float m = clamp(morph * 1.5 - aChance.x * 0.5, 0.0, 1.0);
    m = m * m * (3.0 - 2.0 * m);
    vec4 b = form(rows.y);
    // An attempt is thrown open before it closes into the next one.
    a.xyz = mix(a.xyz, b.xyz, m) * (1.0 + 0.55 * sin(m * 3.14159) * (0.4 + aChance.y));
    light = mix(light, b.w, m);
  }
  vec3 p = turn * a.xyz;
  // The side facing the visitor is lit, the far side falls into the dark.
  if (rows.x != ${FIELD}) light *= mix(0.1, 1.0, smoothstep(-0.75, 0.7, p.z));
  if (rows.x == ${BULB}) {
    float hot = step(2.0, form(rows.x).w);
    float warm = smoothstep(1.1, 0.1, length(a.xyz - vec3(0.0, 0.27, 0.0)));
    light = mix(light + hot * 0.3, light * 1.5 + 0.3 * warm + hot, uLit);
  }
  return vec4(p, light);
}

void main() {
  float sizeA = uSizes.x, sizeB = uSizes.y;
  vec4 a = pose(uFormA, uMorph.x, uTurnA, uField.x, sizeA);
  vec4 b = pose(uFormB, uMorph.y, uTurnB, uField.y, sizeB);

  // Lower digits land first: things are built from the ground up.
  float wait = 0.6 * aChance.x + 0.4 * clamp(b.y * 0.5 + 0.5, 0.0, 1.0);
  float f = clamp(uFlight * 1.7 - wait * 0.7, 0.0, 1.0);
  float e = f * f * (3.0 - 2.0 * f);
  float air = sin(e * 3.14159265);

  // Out along its own column, across in the empty band, in along the next.
  vec3 middle = vec3(mix(uPlaceA.x, uPlaceB.x, smoothstep(0.34, 0.66, e)), mix(uPlaceA.y, uPlaceB.y, e), 0.0);
  vec3 offset = mix(a.xyz * uPlaceA.z, b.xyz * uPlaceB.z, e);
  offset *= 1.0 - 0.8 * air * uStream;
  offset += air * 0.09 * sin(uTime * 1.3 + aChance.wyz * 30.0 + e * 5.0);
  vec3 p = middle + offset;

  float size = mix(sizeA * uPlaceA.z, sizeB * uPlaceB.z, e) * (1.0 - uHide * min(1.0, air * 1.35));
  vLight = mix(a.w, b.w, e) * (1.0 - 0.35 * air) + 0.12 * air;
  float bit = step(0.5, fract(aChance.y * 7.0 + floor(uTime * (0.2 + aChance.z * 0.7) + aChance.w * 5.0) * 0.618));
  vGlyph = vec2((uv.x + bit) * 0.5, uv.y);
  // Digits always face the visitor, so they stay readable.
  gl_Position = projectionMatrix * (modelViewMatrix * vec4(p, 1.0) + vec4(position.xy * vec2(0.69, 1.0) * size, 0.0, 0.0));
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uGlyphs;
varying vec2 vGlyph;
varying float vLight;
void main() {
  float ink = texture2D(uGlyphs, vGlyph).r;
  float light = min(vLight, 1.25);
  float alpha = ink * clamp(light * 1.1, 0.0, 1.0);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(vec3(1.0, 0.99, 0.965) * (0.55 + 0.45 * min(light, 1.0)), alpha);
}`;

/* ------------------------------------------------------------------ Build */

/** Where a stage is, in world units: centre and half its usable size. */
export type Place = { x: number; y: number; size: number };

export type ThoughtState = {
  /** The four stages, in order. */
  places: Place[];
  /** Position in the story: 0 = observe settled, 0.5 = streaming to question. */
  at: number;
  /** 0..1 arrival of the very first form. */
  arrival: number;
  pointer: { x: number; y: number } | null;
  /** True once the last words have settled. */
  right: boolean;
};

export function createThought(compact: boolean, sparkMap: Texture) {
  const style = getComputedStyle(document.documentElement);
  const sans = style.getPropertyValue("--font-geist-sans").trim() || "Arial, sans-serif";
  const mono = style.getPropertyValue("--font-geist-mono").trim() || "monospace";
  const count = compact ? 2000 : 4400;
  const scale = compact ? 1.45 : 1;

  const sheet = document.createElement("canvas");
  sheet.width = 128;
  sheet.height = 96;
  const c = sheet.getContext("2d")!;
  c.fillRect(0, 0, 128, 96);
  c.fillStyle = "#fff";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `600 88px ${mono}`;
  c.fillText("0", 32, 52);
  c.fillText("1", 96, 52);
  const glyphs = new CanvasTexture(sheet);

  const forms = formTexture(count, sans);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3),
  );
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const random = seeded(5);
  geometry.setAttribute("aChance", new InstancedBufferAttribute(new Float32Array(count * 4).map(random), 4));
  geometry.instanceCount = count;

  const uniforms = {
    uForms: { value: forms },
    uGlyphs: { value: glyphs },
    uFormA: { value: new Vector2() },
    uFormB: { value: new Vector2() },
    uMorph: { value: new Vector2() },
    uTurnA: { value: new Matrix3() },
    uTurnB: { value: new Matrix3() },
    uPlaceA: { value: new Vector3() },
    uPlaceB: { value: new Vector3() },
    uSizes: { value: new Vector2() },
    uLens: { value: new Vector2(-0.4, 0.1) },
    uField: { value: new Vector2() },
    uFlight: { value: 0 },
    uStream: { value: 0 },
    uHide: { value: 0 },
    uTime: { value: 0 },
    uLit: { value: 0 },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
  });
  const digits = new Mesh(geometry, material);
  digits.frustumCulled = false;
  digits.renderOrder = 20;

  // The magnifier.
  const metal = new MeshStandardMaterial({ color: 0xe4e4e0, metalness: 1, roughness: 0.24 });
  const rim = new TorusGeometry(LENS + 0.015, 0.024, 20, 96);
  const grip = new CylinderGeometry(0.036, 0.046, 0.42, 24);
  const loupe = new Group();
  const handle = new Mesh(grip, metal);
  handle.position.set(0.545, -0.545, 0);
  handle.rotation.z = Math.PI / 4;
  loupe.add(new Mesh(rim, metal), handle);

  const haloMaterial = new SpriteMaterial({
    map: sparkMap,
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });
  const halo = new Sprite(haloMaterial);
  halo.renderOrder = 19;

  const group = new Group();
  group.add(digits, loupe, halo);

  const euler = new Euler();
  const matrix = new Matrix4();
  const spot = new Vector3();
  const digit = [0.047, 0.066, 0.066, 0.064].map((s) => s * scale);
  let attempt = 0;
  let clock = 0;
  let spin = 0;

  const turnOf = (stage: number, time: number, lean: { x: number; y: number }, out: Matrix3) => {
    if (stage === 0) euler.set(-0.42 + lean.x * 0.5, -0.3 + lean.y * 0.6, 0.06);
    else if (stage === 1) euler.set(0.05 + lean.x * 0.8, Math.sin(time * 0.55) * 0.42 + lean.y * 0.9, 0);
    else if (stage === 2) euler.set(0.42 + lean.x * 0.6, spin + lean.y * 0.8, 0);
    else euler.set(0.14 + lean.x * 0.5, Math.sin(time * 0.4) * 0.6 + lean.y, -0.08);
    return out.setFromMatrix4(matrix.makeRotationFromEuler(euler));
  };

  const update = (dt: number, time: number, state: ThoughtState, lean: { x: number; y: number }) => {
    const { places, at } = state;
    const from = clamp(Math.floor(at), 0, 2);
    const flight = clamp(at - from, 0, 1);
    const arriving = at <= 0;

    // The attempts start once the digits have landed. Each is quickly dropped,
    // the last one stays. Coming back later, the experiment starts over.
    const nearTry = 1 - Math.abs(at - 2);
    if (nearTry <= 0) attempt = clock = 0;
    else if (nearTry > 0.9 && attempt < TRIES.length - 1) {
      clock += dt;
      if (clock > 2.1) {
        clock = 0;
        attempt += 1;
      }
    }
    const morph = attempt < TRIES.length - 1 ? smoothstep(clock, 1.15, 2.1) : 0;
    spin += dt * (0.35 + Math.sin(morph * Math.PI) * 2.4);

    const rows = (stage: number, out: Vector2) => {
      if (stage === 2) out.set(TRIES[attempt], TRIES[Math.min(attempt + 1, TRIES.length - 1)]);
      else out.setScalar([FIELD, QUESTION, 0, BULB][stage]);
    };
    const a = arriving ? 0 : from;
    const b = arriving ? 0 : from + 1;
    rows(a, uniforms.uFormA.value);
    if (arriving) uniforms.uFormA.value.setScalar(SCATTER);
    rows(b, uniforms.uFormB.value);
    uniforms.uMorph.value.set(a === 2 ? morph : 0, b === 2 ? morph : 0);
    turnOf(a, time, lean, uniforms.uTurnA.value);
    turnOf(b, time, lean, uniforms.uTurnB.value);
    uniforms.uPlaceA.value.set(places[a].x, places[a].y, places[a].size);
    uniforms.uPlaceB.value.set(places[b].x, places[b].y, places[b].size);
    uniforms.uSizes.value.set(arriving ? 0 : digit[a], digit[b]);
    uniforms.uFlight.value = arriving ? state.arrival : flight;
    uniforms.uStream.value = arriving ? 0 : 1;
    uniforms.uHide.value = arriving || !compact ? 0 : 1;
    uniforms.uTime.value = time;

    const watching = arriving
      ? smoothstep(state.arrival, 0.75, 1)
      : a === 0
        ? 1 - smoothstep(flight, 0, 0.22)
        : 0;
    uniforms.uField.value.set(arriving ? 0 : watching, arriving ? watching : 0);
    loupe.visible = watching > 0.01;
    if (loupe.visible) {
      const { x, y, size } = places[0];
      let goalX = Math.sin(time * 0.5) * 0.78;
      let goalY = Math.sin(time * 0.83 + 1) * 0.42;
      if (state.pointer) {
        const px = (state.pointer.x - x) / size;
        const py = (state.pointer.y - y) / size;
        if (Math.abs(px) < 1.5 && Math.abs(py) < 1.1) {
          goalX = clamp(px, -0.95, 0.95);
          goalY = clamp(py, -0.55, 0.6);
        }
      }
      const lens = uniforms.uLens.value;
      lens.set(damp(lens.x, goalX, 3.2, dt), damp(lens.y, goalY, 3.2, dt));
      const turn = arriving ? uniforms.uTurnB.value : uniforms.uTurnA.value;
      spot.set(lens.x, lens.y, 0.14).applyMatrix3(turn).multiplyScalar(size);
      loupe.position.set(x + spot.x, y + spot.y, spot.z);
      loupe.rotation.setFromRotationMatrix(matrix.setFromMatrix3(turn));
      loupe.scale.setScalar(size * watching);
    }

    // Built, then switched on, with one flicker like the real thing.
    uniforms.uLit.value = damp(
      uniforms.uLit.value,
      state.right && at > 2.99 ? 1 : 0,
      state.right ? 2.6 : 9,
      dt,
    );
    const lit = uniforms.uLit.value;
    const flicker = lit > 0.12 && lit < 0.4 ? 0.45 + 0.55 * Math.sin(lit * 90) ** 2 : 1;
    haloMaterial.opacity = lit * flicker * (0.62 + 0.05 * Math.sin(time * 1.7));
    halo.visible = lit > 0.01;
    halo.position.set(places[3].x, places[3].y + places[3].size * 0.27, 0);
    halo.scale.setScalar(places[3].size * 3.3);
  };

  return {
    group,
    update,
    textures: [forms, glyphs] as Texture[],
    dispose() {
      [forms, glyphs, geometry, material, metal, rim, grip, haloMaterial].forEach((part) => part.dispose());
    },
  };
}
