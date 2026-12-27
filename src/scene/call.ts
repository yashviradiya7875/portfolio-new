import {
  type BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  LatheGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NormalBlending,
  type Object3D,
  Path,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Shape,
  SpotLight,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { glyphAtlas } from "./portrait";

/**
 * THE CALL
 *
 * Every great idea starts with a conversation. An old telephone rings, its
 * receiver lifts, and two voices wind around each other on their way up.
 *
 * The telephone is a real object, in centimetres, with real light. It is drawn
 * out of sight and then set in zeros and ones: small digits where there is
 * much to see, large ones where the surface is calm.
 */
/** Small digits from top to bottom, and across. Both can be divided by four. */
const GRID = { wide: [232, 164], narrow: [148, 104] } as const;
/** Width of a digit, seen from its height. */
const SLIM = 0.64;
/** Points of the hidden picture along one side of a small digit. */
const FINE = 6;

/** Sharpness levels in the shaders are counted for 8 points. */
const LOD = Math.log2(FINE / 8).toFixed(3);

const HASH = /* glsl */ `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
`;

const SET_VERTEX =
  "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const SET_FRAGMENT = /* glsl */ `
uniform sampler2D uPicture, uGlyphs;
uniform vec2 uGrid, uPointer;
uniform float uTime, uHere, uLens;
varying vec2 vUv;
${HASH}
const vec3 LUM = vec3(0.3, 0.59, 0.11);
float tone(vec2 uv, float lod) {
  float l = dot(textureLod(uPicture, uv, lod).rgb, LUM);
  l = l * 1.5 / (1.0 + l * 0.75);
  return pow(l, 0.62) * smoothstep(0.0, 0.05, l);
}
/* How much there is to see inside a cell of this size. */
float busy(vec2 cell, float size, float lod) {
  vec2 q = size / uGrid;
  vec4 t;
  vec4 a;
  for (int i = 0; i < 4; i++) {
    vec4 c = textureLod(uPicture, (cell + 0.25 + 0.5 * vec2(float(i & 1), float(i >> 1))) * q, lod - 1.0 + ${LOD});
    t[i] = pow(dot(c.rgb, LUM), 0.56);
    a[i] = c.a;
  }
  float lo = min(min(t.x, t.y), min(t.z, t.w)), hi = max(max(t.x, t.y), max(t.z, t.w));
  return hi - lo + 2.0 * (1.0 - min(min(a.x, a.y), min(a.z, a.w)));
}
void main() {
  vec2 p = vUv * uGrid;
  float size = 4.0, lod = 5.0;
  vec2 cell = floor(p / 4.0);
  if (busy(cell, 4.0, 5.0) > 0.05 || hash(cell + 3.0) > 0.26) {
    size = 2.0; lod = 4.0;
    cell = floor(p / 2.0);
    if (busy(cell, 2.0, 4.0) > 0.06 || hash(cell + 7.0) > 0.42) {
      size = 1.0; lod = 3.0;
      cell = floor(p);
    }
  }
  vec2 middle = (cell + 0.5) * size / uGrid;
  float chance = hash(cell * 1.7 + size * 31.0);
  float whole = textureLod(uPicture, middle, lod + ${LOD}).a;
  // Around the outline a few digits have not found their place yet.
  float around = textureLod(uPicture, middle, 6.4 + ${LOD}).a;
  float stray = step(whole, 0.05) * step(0.02, around) * step(0.93, chance) * around;

  float near = uLens * smoothstep(0.13, 0.0, distance((middle - uPointer) * vec2(uGrid.x * ${SLIM.toFixed(2)} / uGrid.y, 1.0), vec2(0.0)));
  float tick = floor(uTime * (0.10 + chance * 0.45 + near * 6.0) + chance * 40.0);
  float one = step(0.5, hash(cell + size * 11.0 + tick * 0.37));
  vec2 inside = fract(p / size);
  float ink = smoothstep(0.12, 0.6, texture2D(uGlyphs, vec2((one + inside.x) * 0.5, inside.y)).a);

  // It gathers from the ground up, large digits first.
  float born = smoothstep(0.0, 0.25, uHere * 1.75 - middle.y * 0.95 - chance * 0.45 + (size - 1.0) * 0.05);
  float lit = tone(vUv, 0.6 + ${LOD}) * (1.0 + near * 0.35);
  float solid = textureLod(uPicture, vUv, 1.0 + ${LOD}).a;
  float c = min(lit * 1.32 + 0.012, 1.0) * ink + lit * 0.27 * (1.0 - ink);
  float a = max(ink, 0.55) * solid * born;
  float loose = ink * stray * born * 0.55 * (1.0 - solid);
  // The picture ends without an edge.
  vec2 rim = min(vUv, 1.0 - vUv);
  float fade = smoothstep(0.0, 0.07, rim.x) * smoothstep(0.0, 0.10, rim.y);
  gl_FragColor = vec4(vec3(1.0, 0.972, 0.925) * (c * solid * born + loose * 0.6), clamp(a + loose, 0.0, 1.0)) * fade;
}
`;

/* The two voices: from the receiver outwards, then around each other. */
const VOICE_VERTEX = /* glsl */ `
uniform mat4 uEye;
uniform vec3 uFrom[2], uAway[2];
uniform vec2 uFrame;
uniform float uTime, uTalk, uFlow;
attribute vec3 aSeed; /* place in the sentence, chance, voice */
varying vec2 vGlyph;
varying float vAlpha;
${HASH}
void main() {
  float f = fract(aSeed.x + uFlow);
  float own = aSeed.y, side = aSeed.z;
  int voice = int(side);
  vec3 from = uFrom[voice], away = uAway[voice];
  // Out of the holes in a cone
  float spin = own * 40.0;
  vec3 out_ = from + away * f * 20.0 + vec3(cos(spin), sin(spin), cos(spin * 1.7)) * (0.5 + 2.2 * f) * fract(own * 7.0);
  // Then up, two strands of one rope
  // First outside past the receiver, one on each side
  float turn = 9.5 * pow(max(f - 0.24, 0.0), 0.9) + (1.0 - side) * 3.14159;
  float wide = mix(12.6, 3.1, smoothstep(0.16, 0.52, f)) + 2.6 * smoothstep(0.7, 1.0, f);
  vec3 axis = mix((uFrom[0] + uFrom[1]) * 0.5, vec3(0.8, 0.0, 0.0), smoothstep(0.1, 0.8, f));
  vec3 up = vec3(axis.x + cos(turn) * wide, mix(from.y - 2.0, 47.0, pow(f, 0.86)), axis.z + sin(turn) * wide);
  up += (vec3(fract(own * 13.0), fract(own * 29.0), fract(own * 53.0)) - 0.5) * (1.1 + 2.6 * f * f);
  vec3 p = mix(out_, up, smoothstep(0.02, 0.2, f));
  vec4 q = uEye * vec4(p, 1.0);

  // Speech has words and pauses.
  float word = smoothstep(0.28, 0.5, 0.5 + 0.5 * sin(aSeed.x * 58.0 + side * 2.0) * sin(aSeed.x * 23.0 + side * 5.0) + 0.22 * own);
  float depth = clamp(0.72 + 0.045 * (p.z - axis.z), 0.35, 1.15);
  float h = (0.0085 + 0.012 * step(0.86, own) + 0.004 * own) * depth;
  vec2 corner = (position.xy - 0.5) * h * vec2(${SLIM.toFixed(2)}, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(q.xy / q.w * 0.5 * uFrame + corner, 0.01, 1.0);
  float tick = floor(uTime * (0.2 + own) + own * 40.0);
  vGlyph = vec2((step(0.5, hash(vec2(own * 91.0, tick * 0.37))) + position.x) * 0.5, position.y);
  vAlpha = word * depth * smoothstep(0.0, 0.04, f) * smoothstep(1.0, 0.62, f) * mix(1.0, 0.62, side)
    * smoothstep(0.0, 0.25, uTalk * 1.25 - f);
  if (vAlpha < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;
const VOICE_FRAGMENT = /* glsl */ `
uniform sampler2D uGlyphs;
varying vec2 vGlyph;
varying float vAlpha;
void main() {
  float a = smoothstep(0.12, 0.6, texture2D(uGlyphs, vGlyph).a) * vAlpha;
  gl_FragColor = vec4(vec3(1.0, 0.972, 0.925) * a, a);
}
`;

/** Rounded cross sections on top of each other: [height, half width, front, back]. */
function loft(levels: number[][], round: number, steps = 70, around = 144) {
  const path = (k: number) =>
    new CatmullRomCurve3(
      levels.map((l) => new Vector3(l[k], l[0], 0)),
      false,
      "centripetal",
    );
  const [w, f, b] = [path(1), path(2), path(3)].map((c) => c.getPoints(steps));
  const at: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++)
    for (let j = 0; j < around; j++) {
      const a = (j / around) * Math.PI * 2;
      const bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / round);
      const s = bend(Math.sin(a));
      const mid = (f[i].x + b[i].x) / 2;
      at.push(bend(Math.cos(a)) * w[i].x, w[i].y, mid + (s * (f[i].x - b[i].x)) / 2);
      if (i < steps) {
        const [p, q] = [i * around + j, i * around + ((j + 1) % around)];
        index.push(p, p + around, q, q, p + around, q + around);
      }
    }
  const geometry = new PlaneGeometry();
  geometry.deleteAttribute("uv");
  geometry.setAttribute("position", new Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Numbers of the dial, each where a finger finds it. */
const hole = (i: number) => ((60 + i * 30) * Math.PI) / 180;
function drawPlate() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#e9e6df";
  c.fillRect(0, 0, 1024, 1024);
  c.fillStyle = "#050505";
  c.font = "700 128px Arial, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (let i = 0; i < 10; i++)
    c.fillText(String((i + 1) % 10), 512 + Math.cos(hole(i)) * 378, 520 - Math.sin(hole(i)) * 378);
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Turn of the dial while it calls 1, 0, 0, 1: quickly around, slowly back. */
function dialled(time: number) {
  let t = time % 11;
  for (const digit of [1, 0, 0, 1]) {
    const angle = ((digit || 10) * 30 + 40) * (Math.PI / 180);
    const there = 0.35 + angle * 0.09;
    const back = 0.2 + angle * 0.2;
    if (t < there) return ease(t / there) * angle;
    if (t < there + 0.1) return angle;
    if (t < there + 0.1 + back) return angle * (1 - (t - there - 0.1) / back);
    t -= there + back + 0.45;
    if (t < 0) return 0;
  }
  return 0;
}

/** `pause` lets the page breathe between the parts. */
export async function createCall(
  renderer: WebGLRenderer,
  compact: boolean,
  room: Texture,
  pause: () => Promise<void>,
) {
  const [cols, rows] = compact ? GRID.narrow : GRID.wide;
  const frame = (cols * SLIM) / rows;
  const trash: Array<{ dispose(): void }> = [];
  const keep = <T extends { dispose(): void }>(thing: T) => {
    trash.push(thing);
    return thing;
  };

  // --------------------------------------------------------------- Telephone
  const scene = new Scene();
  scene.environment = room;
  scene.environmentIntensity = 0.5;
  const eye = new PerspectiveCamera(26.5, frame, 20, 200);
  const paint = (color: number, roughness: number, metalness = 0, more = {}) =>
    keep(new MeshPhysicalMaterial({ color, roughness, metalness, ...more }));
  const put = (
    parent: Object3D,
    geometry: BufferGeometry,
    material: Mesh["material"],
    x = 0,
    y = 0,
    z = 0,
  ) => {
    const mesh = new Mesh(keep(geometry), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const shell = paint(0x5e5d5a, 0.34, 0, { clearcoat: 1, clearcoatRoughness: 0.08, side: DoubleSide });
  const chrome = paint(0xd8d8d8, 0.16, 1, { side: DoubleSide });
  const finger = paint(0x3a3a3a, 0.24, 1);
  const dark = paint(0x0c0c0c, 0.5);

  const phone = new Group();
  phone.rotation.y = -0.5;
  scene.add(phone);
  put(
    phone,
    loft(
      [
        [0.3, 9.6, 10.8, -8.6],
        [0.7, 10.3, 11.6, -9.2],
        [1.7, 10.3, 11.5, -9.2],
        [2.3, 9.9, 10.9, -8.9],
        [4.5, 9.1, 8.8, -8.2],
        [7.5, 7.9, 5.9, -7.2],
        [10, 6.9, 3.6, -6.4],
        [11.4, 6.3, 2.6, -5.9],
        [11.9, 5.7, 2, -5.3],
        [12.05, 4, 0.6, -3.8],
        [12.05, 0.01, -1.6, -1.62],
      ],
      4.2,
    ),
    shell,
  );
  // A bright line above the foot, and four feet
  put(
    phone,
    loft(
      [
        [1.95, 10.05, 11.15, -9.0],
        [2.05, 10.3, 11.4, -9.25],
        [2.3, 10.3, 11.35, -9.25],
        [2.4, 9.9, 10.95, -8.9],
      ],
      4.2,
      8,
    ),
    chrome,
  );
  for (const x of [-7.5, 7.5])
    for (const z of [-6.5, 8.5]) put(phone, new CylinderGeometry(1, 0.9, 0.6, 24), dark, x, 0.3, z);
  await pause();
  // Cradle: a saddle with four horns and the two pins that hang up
  put(phone, new RoundedBoxGeometry(13.4, 1.5, 4.4, 5, 0.7), shell, 0, 12.5, -1.6);
  for (const x of [-1, 1]) {
    put(phone, new RoundedBoxGeometry(2.2, 1.5, 8, 5, 0.7), shell, x * 5.6, 13, -1.6);
    for (const z of [-1, 1]) {
      const horn = put(
        phone,
        new RoundedBoxGeometry(2.1, 3.6, 1.3, 5, 0.62),
        shell,
        x * 5.6,
        14.4,
        -1.6 + z * 3.2,
      );
      horn.rotation.x = z * 0.32;
    }
    put(phone, new CylinderGeometry(0.42, 0.42, 1.6, 24), chrome, x * 3.4, 13.7, -1.6);
  }

  await pause();
  // Dial
  const dial = new Group();
  dial.position.set(0, 6.55, 7.05);
  dial.rotation.x = -0.79;
  phone.add(dial);
  const lathe = (points: number[][], around = 96) =>
    new LatheGeometry(
      points.map(([r, y]) => new Vector2(r, y)),
      around,
    );
  put(
    dial,
    lathe([
      [5.9, -1.2],
      [5.9, 0.35],
      [5.75, 0.55],
      [5.5, 0.58],
      [5.35, 0.45],
      [5.3, 0.1],
    ]),
    chrome,
  ).rotation.x = Math.PI / 2;
  const plate = keep(drawPlate());
  put(dial, new CircleGeometry(5.35, 96), paint(0xffffff, 0.45, 0, { map: plate }), 0, 0, 0.14);
  const disc = new Shape().absarc(0, 0, 4.95, 0, Math.PI * 2);
  for (let i = 0; i < 10; i++)
    disc.holes.push(
      new Path().absarc(Math.cos(hole(i)) * 3.92, Math.sin(hole(i)) * 3.92, 0.79, 0, Math.PI * 2, true),
    );
  const wheel = new Group();
  wheel.position.z = 0.5;
  dial.add(wheel);
  put(
    wheel,
    new ExtrudeGeometry(disc, {
      depth: 0.12,
      bevelThickness: 0.09,
      bevelSize: 0.09,
      bevelSegments: 3,
      curveSegments: 40,
    }),
    finger,
  );
  put(
    wheel,
    lathe([
      [2.75, 0.2],
      [2.7, 0.42],
      [2.5, 0.5],
      [2.35, 0.42],
      [2.3, 0.34],
      [0, 0.34],
    ]),
    chrome,
  ).rotation.x = Math.PI / 2;
  put(wheel, new CylinderGeometry(0.34, 0.4, 0.3, 24), dark, 0, 0, 0.45).rotation.x = Math.PI / 2;
  const stop = put(dial, new RoundedBoxGeometry(2.6, 0.55, 0.22, 4, 0.1), chrome, 4.35, -2.95, 1.02);
  stop.rotation.z = -0.6;

  await pause();
  // Receiver. Its middle is the origin, it speaks towards -y.
  const receiver = new Group();
  phone.add(receiver);
  const arc = new CatmullRomCurve3(
    [
      [-8.4, -0.9],
      [-7, 0.35],
      [-4, 1.35],
      [0, 1.7],
      [4, 1.35],
      [7, 0.35],
      [8.4, -0.9],
    ].map(([x, y]) => new Vector3(x, y, 0)),
  );
  {
    const [steps, around] = [90, 40];
    const at: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = arc.getPoint(t);
      const d = arc.getTangent(t);
      const end = Math.abs(t * 2 - 1);
      const tall = 1.15 + 0.75 * end ** 5;
      const deep = 1.45 + 0.95 * end ** 4;
      for (let j = 0; j < around; j++) {
        const a = (j / around) * Math.PI * 2;
        const flat = (v: number) => Math.sign(v) * Math.abs(v) ** 0.8;
        const [u, v] = [flat(Math.cos(a)) * tall, flat(Math.sin(a)) * deep];
        at.push(p.x - d.y * u, p.y + d.x * u, v);
        if (i < steps) {
          const [k, l] = [i * around + j, i * around + ((j + 1) % around)];
          index.push(k, l, k + around, l, l + around, k + around);
        }
      }
    }
    const grip = new PlaneGeometry();
    grip.deleteAttribute("uv");
    grip.setAttribute("position", new Float32BufferAttribute(at, 3));
    grip.setIndex(index);
    grip.computeVertexNormals();
    put(receiver, grip, shell);
  }
  const holes: Array<[number, number]> = [[0, 0]];
  for (const [n, r] of [
    [6, 0.72],
    [12, 1.44],
  ])
    for (let i = 0; i < n; i++) holes.push([Math.cos((i / n) * 6.283) * r, Math.sin((i / n) * 6.283) * r]);
  const pits = keep(new CylinderGeometry(0.2, 0.2, 0.1, 16));
  const caps = [-1, 1].map((x) => {
    const cap = new Group();
    cap.position.set(x * 8.1, -1.1, 0);
    cap.rotation.z = x * 0.2;
    receiver.add(cap);
    put(
      cap,
      lathe([
        [0, -2.05],
        [2.0, -2.12],
        [2.35, -2.45],
        [2.75, -2.55],
        [3.05, -2.4],
        [3.15, -2.0],
        [3.15, -1.35],
        [3.02, -1.25],
        [3.02, -1.1],
        [3.12, -1.0],
        [3.0, -0.1],
        [2.4, 0.9],
        [1.4, 1.5],
        [0, 1.7],
      ]),
      shell,
    );
    const dots = new InstancedMesh(pits, dark, holes.length);
    holes.forEach(([a, b], i) => dots.setMatrixAt(i, new Matrix4().setPosition(a, -2.08, b)));
    trash.push(dots);
    cap.add(dots);
    return cap;
  });

  await pause();
  // The cord is bent where it is drawn: a spring along a curve of four points.
  const cordUniforms = { uCord: { value: [0, 1, 2, 3].map(() => new Vector3()) } };
  const COILS = compact ? 22 : 27;
  const wire = new CylinderGeometry(1, 1, 1, 8, COILS * 18, true);
  const cordMaterial = keep(new MeshStandardMaterial({ color: 0xa09c96, roughness: 0.42 }));
  cordMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, cordUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform vec3 uCord[4];
        vec3 cordLine(float t) {
          float s = 1.0 - t;
          return s * s * s * uCord[0] + 3.0 * s * s * t * uCord[1] + 3.0 * s * t * t * uCord[2] + t * t * t * uCord[3];
        }
        vec3 cordAt(float t) {
          vec3 d = normalize(cordLine(t + 0.004) - cordLine(t - 0.004));
          vec3 x = normalize(cross(d, vec3(0.13, 0.21, 0.97))), y = cross(d, x);
          float ends = smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.95, t);
          float a = t * ${(COILS * Math.PI * 2).toFixed(3)};
          return cordLine(t) + (x * cos(a) + y * sin(a)) * 0.86 * ends;
        }`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        /* glsl */ `
        float cordT = position.y + 0.5;
        vec3 cordP = cordAt(cordT);
        vec3 cordD = normalize(cordAt(cordT + 0.0006) - cordAt(cordT - 0.0006));
        vec3 cordX = normalize(cross(cordD, vec3(0.31, 0.17, 0.93))), cordY = cross(cordD, cordX);
        vec3 objectNormal = cordX * position.x + cordY * position.z;`,
      )
      .replace("#include <begin_vertex>", "vec3 transformed = cordP + objectNormal * 0.27;");
  };
  const cord = put(phone, wire, cordMaterial);
  cord.frustumCulled = false;
  cord.castShadow = false;

  // The table is only there where light falls on it.
  const table = put(
    scene,
    new PlaneGeometry(90, 90),
    keep(new MeshStandardMaterial({ color: 0x2e2d2b, roughness: 0.6, transparent: true })),
  );
  table.rotation.x = -Math.PI / 2;
  table.castShadow = false;
  (table.material as MeshStandardMaterial).onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vOn;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvOn = position.xy;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vOn;")
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.a = 0.9 * smoothstep(19.5, 9.0, length(vOn * vec2(1.0, 1.15) - vec2(0.0, -1.0)));",
      );
  };

  // Light: one lamp from the left like in the portrait, an edge from behind
  const key = new SpotLight(0xffffff, 40000, 0, 0.42, 0.8, 2);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(compact ? 512 : 1024);
  key.shadow.camera.near = 25;
  key.shadow.camera.far = 120;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.12;
  key.shadow.radius = 4;
  key.target.position.set(0, 12, 0);
  const edge = new DirectionalLight(0xffffff, 4);
  edge.position.set(30, 26, -34);
  const low = new DirectionalLight(0xffffff, 0.5);
  low.position.set(-30, 4, 30);
  scene.add(key, key.target, edge, low);

  await pause();
  // -------------------------------------------------------------- Set in type
  const picture = new WebGLRenderTarget(cols * FINE, rows * FINE, {
    type: HalfFloatType,
    samples: compact ? 2 : 4,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
  });
  const glyphs = keep(glyphAtlas());
  const time = { value: 0 };
  const setUniforms = {
    uPicture: { value: picture.texture },
    uGlyphs: { value: glyphs },
    uGrid: { value: new Vector2(cols, rows) },
    uPointer: { value: new Vector2(-1, -1) },
    uTime: time,
    uHere: { value: 0 },
    uLens: { value: 0 },
  };
  const surface = {
    transparent: true,
    premultipliedAlpha: true,
    blending: NormalBlending,
    depthTest: false,
    depthWrite: false,
  };
  const print = new Mesh(
    keep(new PlaneGeometry(frame, 1)),
    keep(
      new ShaderMaterial({
        ...surface,
        uniforms: setUniforms,
        vertexShader: SET_VERTEX,
        fragmentShader: SET_FRAGMENT,
      }),
    ),
  );
  print.renderOrder = 7;

  const count = compact ? 420 : 1100;
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    seeds[i * 3] = (i + Math.random()) / count;
    seeds[i * 3 + 1] = Math.random();
    seeds[i * 3 + 2] = i % 2;
  }
  const letters = keep(new InstancedBufferGeometry());
  letters.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  letters.setIndex([0, 1, 2, 0, 2, 3]);
  letters.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 3));
  letters.instanceCount = count;
  const voiceUniforms = {
    uGlyphs: { value: glyphs },
    uEye: { value: new Matrix4() },
    uFrom: { value: [new Vector3(), new Vector3()] },
    uAway: { value: [new Vector3(), new Vector3()] },
    uFrame: { value: new Vector2(frame, 1) },
    uTime: time,
    uTalk: { value: 0 },
    uFlow: { value: 0 },
  };
  const voices = new Mesh(
    letters,
    keep(
      new ShaderMaterial({
        ...surface,
        uniforms: voiceUniforms,
        vertexShader: VOICE_VERTEX,
        fragmentShader: VOICE_FRAGMENT,
      }),
    ),
  );
  voices.frustumCulled = false;
  voices.renderOrder = 8;

  /** One unit tall. */
  const group = new Group();
  group.visible = false;
  group.add(print, voices);

  let story = 0;
  let here = 0;
  let lens = 0;
  let eager = 0;
  let dialAt = 0;
  const swing = new Vector3();

  return {
    group,
    scene,
    eye,
    picture,
    frame,
    textures: [glyphs, plate] as Texture[],
    /** Starts from the beginning the next time it comes into view. */
    rest() {
      story = here = dialAt = 0;
    },
    /**
     * `shown` is how much of its place is on the screen, `pointer` is measured
     * in that place from 0 to 1, `keen` is true while the address is pointed at.
     */
    update(
      dt: number,
      now: number,
      shown: number,
      pointer: { x: number; y: number } | null,
      lean: { x: number; y: number },
      keen: boolean,
    ) {
      time.value = now;
      const soft = (from: number, to: number, speed: number) =>
        from + (to - from) * (1 - Math.exp(-speed * dt));
      here = soft(here, shown > 0.3 ? 1 : 0, 1.5);
      if (shown > 0.55) story += dt;
      eager = soft(eager, keen ? 1 : 0, 4);

      // It rings, somebody picks up.
      const bell = story > 0.7 && story < 1.75 ? Math.sin((story - 0.7) * 3) : 0;
      const shake = bell * Math.sin(now * 95);
      phone.position.set(shake * 0.09, Math.abs(shake) * 0.05, 0);
      phone.rotation.z = shake * 0.006;
      const lift = clamp((story - 1.7) / 1.7);
      const up = ease(lift) + Math.sin(lift * Math.PI) * lift * 0.06;
      const turn = ease(clamp((story - 1.9) / 1.7));
      swing.set(
        Math.sin(now * 0.5) * 0.35,
        Math.sin(now * 0.73) * 0.5 + eager * 0.8,
        Math.cos(now * 0.43) * 0.3,
      );
      receiver.position.set(
        up * (0.6 + swing.x),
        15.9 + bell * Math.abs(Math.sin(now * 95)) * 0.18 + up * (8.4 + swing.y),
        -1.6 + up * (4 + swing.z),
      );
      receiver.rotation.set(
        turn * (-0.72 + Math.sin(now * 0.4) * 0.04),
        turn * 0.16,
        turn * (0.34 + Math.sin(now * 0.57) * 0.035 + eager * 0.05),
      );
      const calling = clamp((story - 3.2) / 0.5);
      dialAt += dt * calling * (1 + eager * 0.8);
      wheel.rotation.z = -dialled(dialAt);

      phone.updateMatrixWorld(true);
      const back = phone.matrixWorld.clone().invert();
      caps.forEach((cap, i) => {
        voiceUniforms.uFrom.value[i].set(0, -2.4, 0).applyMatrix4(cap.matrixWorld);
        voiceUniforms.uAway.value[i].set(0, -1, 0).transformDirection(cap.matrixWorld);
      });
      const [a, b, c, d] = cordUniforms.uCord.value;
      a.set(-2.9, -0.2, 0).applyMatrix4(caps[0].matrixWorld).applyMatrix4(back);
      d.set(-9.3, 2.6, -5);
      b.copy(a).add(swing.set(-5.5 - up * 1.5, -6 - up * 5 + Math.sin(now * 0.6) * 0.5, 1));
      c.copy(d).add(swing.set(-8 - up, 1.5 + Math.sin(now * 0.5 + 1) * 0.5, 4));

      const talk = clamp((story - 2.6) / 2.4);
      voiceUniforms.uTalk.value = talk * here;
      voiceUniforms.uFlow.value += dt * (0.055 + eager * 0.075);

      // The lamp follows the pointer a little, and so does the eye.
      key.position.set(-52 + lean.y * 60, 48 - lean.x * 30, 30);
      const turnBy = lean.y * 0.5;
      eye.position.set(Math.sin(turnBy) * 96, 36 + lean.x * 30, Math.cos(turnBy) * 96);
      eye.lookAt(0.2, 19.6, 0);
      eye.updateMatrixWorld();
      voiceUniforms.uEye.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      setUniforms.uHere.value = here;
      lens = soft(lens, pointer ? 1 : 0, 4);
      setUniforms.uLens.value = lens;
      if (pointer) setUniforms.uPointer.value.set(pointer.x, 1 - pointer.y);
    },
    /** Draws the telephone out of sight. */
    draw() {
      const { shadowMap } = renderer;
      shadowMap.enabled = true;
      shadowMap.needsUpdate = true;
      renderer.setRenderTarget(picture);
      renderer.clear();
      renderer.render(scene, eye);
      renderer.setRenderTarget(null);
    },
    dispose() {
      trash.forEach((thing) => thing.dispose());
      picture.dispose();
      key.dispose();
    },
  };
}
