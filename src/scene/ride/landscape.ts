import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type CubeCamera,
  type IUniform,
  type Texture,
  type WebGLRenderer,
  type Wrapping,
} from "three";
import { bakeReflections } from "../studio";
import { loadPicture } from "./pictures";

/**
 * THE LANDSCAPE
 *
 * Everything around the photographs: sky, fields, trees, tarmac, grass, dust.
 * One unit is one metre, and the eye is 1.4 metres above the road. Colours are
 * the ones each stretch of road names, see marks in road.ts.
 *
 * Trees, grass and tarmac are photo-scanned plants and roads from Poly Haven
 * (CC0), drawn once into pictures by scripts/nature. Those hold no colours but
 * light: red is what the open sky reaches, green what the low sun behind them
 * reaches, blue is dry or fresh. So every stretch can light them its own way.
 */
export type Shared = Record<string, IUniform>;

/** Repeating noise: two soft clouds, cells, and grain. */
export function createNoise() {
  const size = 256;
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const layer = (first: number, octaves: number) => {
    const out = new Float32Array(size * size);
    let gain = 0.5;
    for (let o = 0, cells = first; o < octaves; o++, cells *= 2, gain *= 0.5) {
      const grid = Float32Array.from({ length: cells * cells }, random);
      for (let y = 0; y < size; y++) {
        const fy = (y / size) * cells;
        const y0 = Math.floor(fy);
        const ty = fy - y0;
        const sy = ty * ty * (3 - 2 * ty);
        const row = y0 * cells;
        const next = ((y0 + 1) % cells) * cells;
        for (let x = 0; x < size; x++) {
          const fx = (x / size) * cells;
          const x0 = Math.floor(fx);
          const x1 = (x0 + 1) % cells;
          const tx = fx - x0;
          const sx = tx * tx * (3 - 2 * tx);
          const a = grid[row + x0] + (grid[row + x1] - grid[row + x0]) * sx;
          const b = grid[next + x0] + (grid[next + x1] - grid[next + x0]) * sx;
          out[y * size + x] += (a + (b - a) * sy) * gain;
        }
      }
    }
    return out;
  };
  const soft = layer(4, 6);
  const other = layer(6, 5);
  const fine = layer(32, 3);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = soft[i] * 255;
    data[i * 4 + 1] = other[i] * 255;
    data[i * 4 + 2] = fine[i] * 290;
    data[i * 4 + 3] = random() * 255;
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Loads the pictures of plants and road. */
export async function loadNature(renderer: WebGLRenderer, compact: boolean) {
  const load = async (name: string, wrapS: Wrapping, wrapT: Wrapping, premultiply: boolean) => {
    const { texture } = await loadPicture(renderer, `/ride/${name}${compact ? "-small" : ""}.webp`, {
      premultiply,
      prepare: (t) => {
        t.wrapS = wrapS;
        t.wrapT = wrapT;
        t.anisotropy = compact ? 4 : 8;
      },
    });
    return texture;
  };
  const [trees, grass, tarmac] = await Promise.all([
    load("trees", ClampToEdgeWrapping, ClampToEdgeWrapping, true),
    load("grass", RepeatWrapping, ClampToEdgeWrapping, true),
    load("tarmac", RepeatWrapping, RepeatWrapping, false),
  ]);
  return { trees, grass, tarmac };
}
export type Nature = Awaited<ReturnType<typeof loadNature>>;

/** The colour of a plant from the light its picture holds. */
const PLANT = /* glsl */ `
vec3 plant(vec4 t, vec3 top, vec3 low, vec3 land, vec3 sun, float night) {
  vec3 v = t.rgb / max(t.a, 0.02);
  v.rg *= v.rg;
  vec3 dry = vec3(0.62, 0.50, 0.33), fresh = vec3(0.36, 0.46, 0.17);
  vec3 skin = mix(mix(dry, fresh, clamp((v.b - 0.46) * 3.4, 0.0, 1.0)), land * 1.5, mix(0.08, 0.22, night));
  vec3 open = top * top * 0.75 + low * low * 0.55 + 0.012;
  return sqrt(skin * (open * v.r * 0.92 + sun * sun * v.g * mix(0.85, 0.22, night)));
}
`;

const SCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }
`;

/* ------------------------------------------------------------------- sky */

const SKY_FRAGMENT = /* glsl */ `
uniform sampler2D uNoise, uTrees, uGrass;
uniform vec3 uTop, uLow, uLand;
uniform vec2 uLook;
uniform float uX, uAspect, uTime, uFlip, uNight, uRush, uTall;
varying vec2 vUv;
const float VIEW = 0.5735;
/* Crowns of trees: broad shapes, then branches, then leaves. */
float trees(float x, float y, float seed) {
  float h = texture2D(uNoise, vec2(x * 0.0037, seed)).r * 1.7 - 0.55;
  // No two trees are the same width or height, and most stand in each other's way.
  for (int i = 0; i < 2; i++) {
    float n = float(i);
    float at = x * (0.083 + n * 0.071) + texture2D(uNoise, vec2(x * 0.0047, seed + 0.31 + n * 0.2)).g * 5.0;
    float own = fract(sin(floor(at) * 41.3 + n * 7.0 + seed * 90.0) * 4375.5);
    float side = (fract(at) - 0.5) * (2.0 + own);
    h = max(h, (0.30 + own * 0.62) * sqrt(max(1.0 - side * side, 0.0)) * (0.55 + 0.5 * texture2D(uNoise, vec2(x * 0.0061, seed + 0.8)).r));
  }
  h += (texture2D(uNoise, vec2(x * 0.045, y * 0.05 + seed)).g - 0.5) * 0.34;
  h += (texture2D(uNoise, vec2(x * 0.15, y * 0.16 + seed)).b - 0.5) * 0.16;
  return max(h, 0.05);
}
${PLANT}
float hash(float n) { return fract(sin(n * 91.345) * 4753.5453); }
/* A row of scanned trees, d metres away, one in every so many metres. */
vec4 orchard(vec2 p, float d, float cell, float seed, float chance, float pixel) {
  float x = p.x * d + uX;
  float i = floor(x / cell) + seed;
  if (hash(i) > chance) return vec4(0.0);
  float kind = floor(hash(i + 0.37) * 8.0);
  // The last one is a bush.
  float size = cell * (0.66 + 0.32 * hash(i + 0.71)) * (kind > 6.5 ? 0.42 : 1.0);
  float aside = (hash(i + 0.13) - 0.5) * (cell - size);
  vec2 q = vec2((fract(x / cell) - 0.5) * cell - aside, p.y * d + 1.4) / size;
  if (abs(q.x) > 0.49 || q.y < 0.0 || q.y > 0.99) return vec4(0.0);
  if (hash(i + 0.53) > 0.5) q.x = -q.x;
  // Crowns move in the wind, trunks do not.
  q.x += sin(uTime * 0.9 + i * 2.0 + q.y * 3.0) * 0.004 * q.y * q.y;
  vec2 uv = (vec2(mod(kind, 4.0), floor(kind / 4.0)) + vec2(q.x + 0.5, 1.0 - q.y)) / vec2(4.0, 2.0);
  return textureLod(uTrees, uv, clamp(log2(pixel * d / size * float(textureSize(uTrees, 0).y / 2)), 0.0, 4.0));
}
void main() {
  vec2 p = vec2((vUv.x - 0.5) * uAspect, mix(vUv.y, 1.0 - vUv.y, uFlip) - 0.5) * VIEW + uLook;
  vec3 sun = mix(uLow, vec3(1.0, 0.86, 0.64), 0.42);
  vec2 glowAt = p - vec2(0.16 * uAspect * VIEW, 0.02);
  float glow = exp(-dot(glowAt * vec2(0.7, 1.7), glowAt * vec2(0.7, 1.7)) * 34.0);

  // Sky: the colour of the ground light climbs, thins and gives way.
  float up = max(p.y, 0.0) / (VIEW * 0.5);
  vec3 c = mix(uLow, uTop, pow(smoothstep(-0.04, 1.05, up), 0.72));
  c = mix(c, sun, glow * 0.62);
  // High thin cloud, seen in perspective, lit from below the horizon.
  float pixel = VIEW / uTall;
  float lift = 1.0 / (p.y + 0.055);
  vec2 q = vec2(p.x * lift * 0.055 + uX * 0.00042, lift * 0.034) + vec2(uTime * 0.0006, 0.0);
  float body = texture2D(uNoise, q).r * 0.62 + texture2D(uNoise, q * vec2(2.3, 3.1) + 0.37).g * 0.38;
  float wisp = texture2D(uNoise, q * vec2(6.0, 11.0) + body * 0.18).r;
  float cloud = smoothstep(0.47, 0.72, body + (wisp - 0.5) * 0.24) * smoothstep(0.02, 0.09, p.y);
  float thick = smoothstep(0.58, 0.8, body);
  vec3 lit = mix(mix(uLow, vec3(1.0), 0.16 * (1.0 - uNight)), sun * 1.08, 0.35 + glow);
  vec3 dark = mix(uTop, uLow, 0.30) * 0.86;
  c = mix(c, mix(lit, dark, thick * 0.8 * smoothstep(0.1, 0.9, up + 0.25)), cloud * 0.62);

  // Far hills, then two rows of trees, each with less air in front of it.
  vec3 air = mix(uLow, sun, glow * 0.7);
  float x = p.x;
  float ridge = 0.012 + texture2D(uNoise, vec2(x * 0.32 + uX * 0.00009, 0.13)).r * 0.052;
  float ridge2 = 0.002 + texture2D(uNoise, vec2(x * 0.55 + uX * 0.0002, 0.61)).r * 0.038;
  float px = 0.0016;
  c = mix(c, mix(air, uLand, 0.26), smoothstep(px, -px, p.y - ridge));
  c = mix(c, mix(air, uLand, 0.42), smoothstep(px, -px, p.y - ridge2));
  float far = trees(x * 210.0 + uX, p.y * 210.0, 0.17) * 6.5 / 210.0;
  c = mix(c, mix(air, uLand, 0.6) * (0.86 + 0.14 * texture2D(uNoise, vec2(x * 9.0 + uX * 0.043, p.y * 14.0)).b), smoothstep(px, -px, p.y - far));

  // Fields up to the horizon
  vec3 haze = mix(air, uLand, 0.44);
  if (p.y < 0.0) {
    float d = 1.4 / max(-p.y, 0.0022);
    vec2 g = vec2(p.x * d + uX, d);
    float large = texture2D(uNoise, g * vec2(0.006, 0.011)).r;
    float strip = texture2D(uNoise, vec2(g.y * 0.021, 0.3)).g;
    vec3 far_ = mix(uLand * 1.05, mix(uLand, uLow, 0.36), clamp((large - 0.3) * 1.3 + (strip - 0.5) * 0.7, 0.0, 1.0));
    c = mix(far_, haze, 1.0 - exp(-d * 0.011));
  }
  // Trees that stand by themselves, the farther the more air before them
  vec3 last = sun * (0.8 + glow * 0.9);
  for (int i = 0; i < 3; i++) {
    float n = float(i);
    float d = n < 0.5 ? 165.0 : n < 1.5 ? 98.0 : 58.0;
    vec4 t = orchard(p, d, n < 0.5 ? 13.0 : n < 1.5 ? 12.0 : 10.5, n * 57.0, n < 0.5 ? 0.8 : n < 1.5 ? 0.5 : 0.3, pixel);
    if (t.a < 0.01) continue;
    vec3 tree = plant(t, uTop, uLow, uLand, last, uNight);
    c = mix(c, mix(tree, mix(air, uLand, 0.35), 1.0 - exp(-d * 0.0052)), t.a);
  }
  // The meadow: rows of scanned grass, one behind the other
  for (int i = 0; i < 9; i++) {
    float n = float(i);
    float d = 74.0 * pow(0.742, n);
    float up = p.y * d + 1.4;
    if (up > 1.0) continue;
    float gx = p.x * d + uX + n * 3.7;
    float large = texture2D(uNoise, vec2(gx * 0.017, n * 0.17)).r;
    up /= 0.62 + large * 0.62;
    gx += up * up * (sin(uTime * 1.5 + gx * 0.6 + n) * 0.05 + sin(uTime * 3.3 + gx * 1.9) * 0.014);
    float lod = clamp(log2(pixel * d * float(textureSize(uGrass, 0).y / 4)) + uRush * 1.1, 0.0, 4.0);
    float rim = exp2(lod) * 2.0 / float(textureSize(uGrass, 0).y);
    float line = mod(n, 3.0) < 1.5 ? 2.0 : 3.0;
    vec4 t = textureLod(uGrass, vec2(gx * 0.125, (line + clamp(1.0 - up, rim, 1.0 - rim)) * 0.25), lod);
    t *= smoothstep(1.0, 0.86, up);
    float cover = smoothstep(0.04, mix(0.85, 0.5, smoothstep(8.0, 40.0, d)), t.a);
    // Below the stalks it is dense and dark.
    vec3 row = plant(t, uTop, uLow, uLand, last, uNight) * (0.72 + 0.55 * large) * (0.62 + 0.38 * smoothstep(0.0, 0.42, up));
    cover = max(cover, smoothstep(0.10, 0.0, up));
    row = mix(uLand * 0.42, row, smoothstep(0.02, 0.2, t.a));
    c = mix(c, mix(row, haze, 1.0 - exp(-d * 0.011)), cover);
  }
  c += (texture2D(uNoise, gl_FragCoord.xy / 256.0).a - 0.5) * 0.012;
  gl_FragColor = vec4(c, 1.0);
}
`;

export function createSky(shared: Shared, { trees, grass }: Nature) {
  const uniforms = {
    ...shared,
    uTrees: { value: trees },
    uGrass: { value: grass },
    /** Height of the picture in points. */
    uTall: { value: 1000 },
    uAspect: { value: 1 },
    uLook: { value: new Vector2() },
    uFlip: { value: 0 },
  };
  const mesh = new Mesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({
      uniforms,
      vertexShader: SCREEN_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    }),
  );
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/* ------------------------------------------------------------------ road */

const ROAD_VERTEX = /* glsl */ `
varying vec3 vAt;
void main() {
  vAt = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
}
`;
const ROAD_FRAGMENT = /* glsl */ `
uniform sampler2D uTarmac, uNoise, uMirror;
uniform vec2 uScreen, uOffset;
uniform vec3 uTop, uLow, uLand;
uniform vec4 uBeam;
uniform vec3 uBike;
uniform float uX, uGap, uRush, uNight;
varying vec3 vAt;
vec3 linear(vec3 c) { return c * c; }
void main() {
  vec2 g = vec2(vAt.x + uX, vAt.z);
  // Three metres of scanned road, its cracks along the ride
  vec3 drift = texture2D(uNoise, g * vec2(0.021, 0.05) + 0.7).rgb;
  vec2 uv = vec2(g.y + (drift.r - 0.5) * 0.22, g.x) / 3.0;
  // The shutter stays open a moment: the ground smears along the ride.
  vec2 dx = dFdx(uv) * (1.0 + uRush * 22.0), dy = dFdy(uv);
  vec4 t = textureGrad(uTarmac, uv, dx, dy);
  float hx = textureGrad(uTarmac, uv + vec2(0.0016, 0.0), dx, dy).r;
  float hz = textureGrad(uTarmac, uv + vec2(0.0, 0.0016), dx, dy).r;
  vec3 n = normalize(vec3((t.r - hz) * 0.9, 1.0, (t.r - hx) * 0.9));
  vec3 slow = texture2D(uNoise, g * vec2(0.07, 0.16)).rgb;
  vec3 wide = texture2D(uNoise, g * vec2(0.019, 0.09) + 0.4).rgb;

  // Tyres have polished two tracks, dust has settled along the verge.
  float track = exp(-pow((vAt.z - 0.42) / 0.2, 2.0)) + exp(-pow((vAt.z - 1.35) / 0.22, 2.0));
  float dust = smoothstep(0.42, -0.1, vAt.z + (slow.r - 0.5) * 0.6);
  // The scan is even; a road that is driven on is not.
  float tone = 0.35 + t.g * t.g * 1.9;
  vec3 ground = vec3(0.108, 0.106, 0.104) * tone * (0.62 + slow.g * 0.76);
  ground *= 1.0 - track * 0.2;
  // Here and there it was mended: a darker field with a seam of tar.
  float field = floor(g.x / 13.0), own = fract(sin(field * 12.9898) * 43758.5453);
  vec2 patchAt = vec2(abs(fract(g.x / 13.0) - 0.5) * 13.0 - 1.0 - own * 2.2, abs(vAt.z - 0.75 - own * 0.8) - 0.42) + (slow.b - 0.5) * 0.05;
  float outside = max(patchAt.x, patchAt.y), mended = step(0.45, own);
  ground *= 1.0 - mended * (0.3 * smoothstep(0.01, -0.01, outside) + 0.5 * smoothstep(0.03, 0.0, abs(outside)));
  ground = mix(ground, linear(mix(uLand, vec3(0.42, 0.35, 0.27), 0.45)) * (0.4 + t.g), dust * 0.55);
  // The edge has crumbled. Behind it lies gravel, a little lower.
  vec4 stone = textureGrad(uTarmac, uv * 0.61 + 0.3, dx * 0.61, dy * 0.61);
  float lip = vAt.z + 0.10 + (texture2D(uNoise, g * vec2(0.31, 0.5)).g - 0.5) * 0.24 + (stone.r - 0.5) * 0.1;
  float shoulder = smoothstep(0.012, -0.012, lip);
  vec3 gravel = linear(mix(uLand, vec3(0.52, 0.44, 0.34), 0.5)) * (0.25 + stone.g * stone.g * 2.4) * (0.6 + slow.g * 0.7);
  ground = mix(ground * (1.0 - 0.55 * smoothstep(0.05, 0.0, abs(lip))), gravel, shoulder);

  // Old paint: worn off the stones first.
  float wear = smoothstep(0.12, 0.36, t.r * 0.5 + texture2D(uNoise, g * vec2(0.35, 0.8)).g * 0.62 - 0.24);
  float smear = 0.012 + uRush * 0.22;
  float along = abs(fract(g.x / uGap) - 0.5) * uGap;
  float dash = smoothstep(uGap * 0.2 + smear, uGap * 0.2 - smear, along) * mix(1.0, 0.74, uRush);
  float line = smoothstep(0.012, 0.0, abs(vAt.z - 0.1) - 0.04) * 0.75;
  line = max(line, dash * smoothstep(0.012, 0.0, abs(vAt.z - 1.72) - 0.055));
  ground = mix(ground, vec3(0.46, 0.44, 0.40) * (0.55 + t.g * 0.8), line * wear * (1.0 - shoulder) * (0.62 + 0.4 * slow.r));

  // Light: open sky from above, the last sun from behind.
  vec3 sky = linear(mix(uTop, uLow, 0.55)), low = linear(uLow);
  float back = clamp(dot(n, normalize(vec3(0.3, 0.42, -0.86))) * 1.25, 0.0, 1.4);
  vec3 c = ground * (sky * 0.85 + low * back * 0.95 + 0.045);

  // Rain has left a film and a few puddles. They hold the photographs.
  vec3 v = normalize(cameraPosition - vAt);
  float pool = smoothstep(0.565, 0.64, wide.r * 0.72 + slow.r * 0.28 - dust * 0.2 + 0.03) * (1.0 - line * 0.35) * (1.0 - shoulder);
  float damp = 0.16 + 0.34 * smoothstep(0.40, 0.58, wide.r) + track * 0.10 - shoulder * 0.12;
  vec3 m = mix(n, vec3(0.0, 1.0, 0.0), pool * 0.96);
  float f = 0.04 + 0.96 * pow(1.0 - max(dot(m, v), 0.0), 5.0);
  vec2 s = (gl_FragCoord.xy - uOffset) / uScreen + m.xz * vec2(0.05, 0.16);
  // Rough ground pulls a reflection long, still water keeps it.
  float reach = mix(0.075, 0.004, pool);
  vec3 r = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float o = (float(i) - 2.5) / 2.5;
    r += linear(texture2D(uMirror, s + vec2(o * 0.10 * reach, o * reach)).rgb);
  }
  r /= 6.0;
  c = mix(c, ground * 0.14, pool * 0.85);
  c += r * mix(damp * (0.4 + t.r) * f * 1.5, f * 1.9 + 0.07, pool);

  // The headlamp
  vec2 to = vAt.xz - uBeam.xy;
  vec2 dir = normalize(uBeam.zw + 1e-5);
  float ahead = dot(to, dir), aside = dot(to, vec2(-dir.y, dir.x));
  float spread = 0.16 + max(ahead, 0.0) * 0.34;
  float light = exp(-aside * aside / (spread * spread)) * smoothstep(0.05, 0.9, ahead) / (0.6 + ahead * ahead * 0.34);
  light *= length(uBeam.zw) * (0.85 + 0.3 * slow.b);
  c += (ground * 5.2 * (0.55 + 0.75 * t.r) + 0.02 * pool) * light * vec3(1.0, 0.86, 0.62);

  // Ambient shade under the bike
  vec2 e = vec2((vAt.x - uBike.x) / uBike.y, (vAt.z - uBike.z) / 0.42);
  c *= mix(0.42, 1.0, smoothstep(0.0, 1.0, length(e)));
  gl_FragColor = vec4(sqrt(c / (1.0 + c * 0.18)), 1.0);
}
`;

export function createTarmac(shared: Shared, { tarmac }: Nature) {
  const plane = new PlaneGeometry(1, 1);
  const uniforms = {
    ...shared,
    uTarmac: { value: tarmac },
    uMirror: { value: null as Texture | null },
    uScreen: { value: new Vector2(1, 1) },
    uOffset: { value: new Vector2() },
    /** Lamp on the ground (x, z) and where it points, as long as it is bright. */
    uBeam: { value: new Vector4() },
    uBike: { value: new Vector3(0, 1, 0.75) },
    uGap: { value: 3.4 },
  };
  const mesh = new Mesh(
    plane,
    new ShaderMaterial({
      uniforms,
      vertexShader: ROAD_VERTEX,
      fragmentShader: ROAD_FRAGMENT,
      // Photographs are transparent, and only those are drawn in our order.
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 50;
  return {
    mesh,
    uniforms,
    dispose() {
      plane.dispose();
      mesh.material.dispose();
    },
  };
}

/* ----------------------------------------------------------------- grass */

const GRASS_VERTEX = /* glsl */ `
attribute vec3 aRow; // which picture, metres across, where it begins
varying vec2 vAt;
varying vec3 vRow;
void main() {
  vAt = vec2(position.x, uv.y);
  vRow = aRow;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;
const GRASS_FRAGMENT = /* glsl */ `
uniform sampler2D uNoise, uGrass;
uniform vec3 uTop, uLow, uLand;
uniform float uX, uTime, uRush, uNight;
varying vec2 vAt;
varying vec3 vRow;
${PLANT}
void main() {
  float x = vAt.x + uX + vRow.z;
  float large = texture2D(uNoise, vec2(x * 0.043, vRow.z)).r;
  // Every clump has its own height, so the picture never seems to repeat.
  float up = vAt.y / (0.45 + large * 0.85);
  // The bike's wind and the evening's
  float gust = sin(uTime * 1.7 + x * 1.3) * 0.045 + sin(uTime * 4.1 + x * 3.7) * 0.012 + uRush * 0.05;
  float across = (x + up * up * gust) / vRow.y;
  vec2 at = vec2(across, (vRow.x + clamp(1.0 - up, 0.012, 0.988)) * 0.25);
  // The shutter stays open a moment.
  vec2 dx = vec2(dFdx(across) * (1.0 + uRush * 9.0), 0.0), dy = vec2(0.0, dFdy(vAt.y) * 0.25);
  vec4 t = textureGrad(uGrass, at, dx, dy);
  float a = smoothstep(0.05, 0.8, t.a) * smoothstep(1.0, 0.86, up);
  vec3 sun = mix(uLow, vec3(1.0, 0.86, 0.64), 0.42);
  vec3 c = plant(t, uTop, uLow, uLand, sun, uNight) * (0.75 + 0.5 * large) * (0.45 + 0.55 * smoothstep(0.0, 0.35, up));
  gl_FragColor = vec4(c, a);
}
`;

/** The verge: scanned grass and weeds in three rows between road and prints. */
export function createGrass(shared: Shared, { grass }: Nature, ground: number) {
  const rows = [
    { z: -0.52, tall: 0.42, picture: 0, wide: 3.4 },
    { z: -0.36, tall: 0.34, picture: 1, wide: 2.9 },
    { z: -0.22, tall: 0.25, picture: 0, wide: 2.3 },
  ];
  const half = 15;
  const quad = [-1, 0, 1, 0, -1, 1, 1, 1];
  const geometry = new BufferGeometry();
  const spread = (
    size: number,
    of: (row: (typeof rows)[number], x: number, y: number, i: number) => number[],
  ) =>
    new BufferAttribute(
      Float32Array.from(
        rows.flatMap((row, i) => [0, 1, 2, 3].flatMap((k) => of(row, quad[k * 2], quad[k * 2 + 1], i))),
      ),
      size,
    );
  geometry.setAttribute(
    "position",
    spread(3, ({ z, tall }, x, y) => [x * half, ground + y * tall, z]),
  );
  geometry.setAttribute(
    "uv",
    spread(2, (_, x, y) => [x, y]),
  );
  geometry.setAttribute(
    "aRow",
    spread(3, ({ picture, wide }, _x, _y, i) => [picture, wide, i * 5.37]),
  );
  geometry.setIndex(rows.flatMap((_, i) => [0, 1, 2, 2, 1, 3].map((k) => k + i * 4)));
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms: { ...shared, uGrass: { value: grass } },
      vertexShader: GRASS_VERTEX,
      fragmentShader: GRASS_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 52;
  return mesh;
}

/* ----------------------------------------------------------------- skids */

const SKID_VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec2 vAt;
void main() {
  vUv = uv;
  vec4 p = modelMatrix * vec4(position, 1.0);
  vAt = position.xz;
  gl_Position = projectionMatrix * viewMatrix * p;
}
`;
const SKID_FRAGMENT = /* glsl */ `
uniform sampler2D uNoise;
uniform float uDark;
varying vec2 vUv;
varying vec2 vAt;
void main() {
  // Rubber is left by the knobs at the sides more than by the middle.
  float x = abs(vUv.y * 2.0 - 1.0);
  float a = smoothstep(1.0, 0.72, x) * (0.55 + 0.45 * smoothstep(0.1, 0.7, x));
  a *= 0.5 + 0.9 * texture2D(uNoise, vAt * vec2(0.4, 3.1)).b;
  a *= smoothstep(0.0, 0.16, vUv.x);
  gl_FragColor = vec4(0.012, 0.011, 0.010, clamp(a, 0.0, 1.0) * uDark);
}
`;
/** The black line a braked tyre leaves. Points are world units on the road. */
export function createSkid(shared: Shared, ground: number, width: number, dark: number) {
  const steps = 48;
  const position = new BufferAttribute(new Float32Array((steps + 1) * 6), 3);
  const uv = new BufferAttribute(new Float32Array((steps + 1) * 4), 2);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", position);
  geometry.setAttribute("uv", uv);
  geometry.setIndex(Array.from({ length: steps }, (_, i) => [0, 1, 2, 2, 1, 3].map((k) => k + i * 2)).flat());
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms: { uNoise: shared.uNoise, uDark: { value: dark } },
      vertexShader: SKID_VERTEX,
      fragmentShader: SKID_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: DoubleSide,
    }),
  );
  mesh.position.y = ground;
  mesh.frustumCulled = false;
  mesh.renderOrder = 51;
  mesh.visible = false;
  return {
    mesh,
    /** `path(t)` is where the tyre was at t = 0..1, up to now. */
    draw(path: (t: number) => { x: number; z: number }) {
      const points = Array.from({ length: steps + 1 }, (_, i) => path(i / steps));
      points.forEach((p, i) => {
        const a = points[Math.max(0, i - 1)];
        const b = points[Math.min(steps, i + 1)];
        const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const [nx, nz] = [(-(b.z - a.z) / long) * width, ((b.x - a.x) / long) * width];
        position.setXYZ(i * 2, p.x - nx, 0, p.z - nz);
        position.setXYZ(i * 2 + 1, p.x + nx, 0, p.z + nz);
        uv.setXY(i * 2, i / steps, 0);
        uv.setXY(i * 2 + 1, i / steps, 1);
      });
      position.needsUpdate = uv.needsUpdate = true;
    },
  };
}

/* ------------------------------------------------------------------ dust */

const DUST_VERTEX = /* glsl */ `
attribute vec4 aLife; // age 0..1, size, chance, 0 = dust and 1 = tyre smoke
uniform float uUnit;
varying vec4 vLife;
void main() {
  vLife = aLife;
  vec4 p = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_PointSize = aLife.y * (0.35 + aLife.x * mix(1.6, 2.3, aLife.w)) * uUnit / -p.z;
}
`;
const DUST_FRAGMENT = /* glsl */ `
uniform sampler2D uNoise;
uniform vec3 uTop, uLow, uLand;
varying vec4 vLife;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float puff = texture2D(uNoise, p * 0.32 + vLife.z + vLife.x * 0.06).r;
  // Smoke curls: its edge is eaten away by finer noise as it ages.
  float curl = texture2D(uNoise, p * 0.85 + vLife.z * 3.7 - vLife.x * 0.1).g;
  float a = smoothstep(0.5, 0.05, length(p) + (puff - 0.5) * 0.5 + (curl - 0.45) * vLife.w * (0.5 + vLife.x * 0.7));
  a *= smoothstep(0.0, 0.12, vLife.x) * (1.0 - vLife.x) * (1.0 - vLife.x) * mix(0.24, 0.34, vLife.w);
  vec3 c = mix(mix(uLand, uLow, 0.62) + 0.06, mix(uTop, uLow, 0.4) * 0.35 + vec3(0.40, 0.395, 0.385) + (curl - 0.5) * 0.35 - p.y * 0.22, vLife.w);
  gl_FragColor = vec4(c * a, a);
}
`;
export function createDust(shared: Shared, ground: number, compact: boolean) {
  const count = compact ? 48 : 110;
  const position = new BufferAttribute(new Float32Array(count * 3), 3);
  const life = new BufferAttribute(new Float32Array(count * 4).fill(1), 4);
  const drift = new Float32Array(count * 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", position);
  geometry.setAttribute("aLife", life);
  const uniforms = { ...shared, uUnit: { value: 1000 } };
  const points = new Points(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: DUST_VERTEX,
      fragmentShader: DUST_FRAGMENT,
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 61;
  let next = 0;
  let owed = 0;
  return {
    points,
    uniforms,
    /**
     * Speed in metres per second; the rear wheel touches the road at x, z.
     * `burn` is how hard its tyre slides, 0..1.
     */
    step(dt: number, speed: number, x: number, z: number, burn: number) {
      const fast = Math.min(1, Math.abs(speed) / 9);
      owed = Math.min(5, owed + dt * (fast * (compact ? 26 : 60) + burn * (compact ? 44 : 92)));
      while (owed >= 1) {
        owed--;
        const smoke = Math.random() < burn * 1.4 ? 1 : 0;
        position.setXYZ(
          next,
          x + (Math.random() - 0.5) * 0.2,
          ground + 0.03 + smoke * 0.06,
          z + (Math.random() - 0.4) * 0.16,
        );
        life.setXYZW(next, 0, (0.3 + Math.random() * 0.55) * (1 + smoke * 0.35), Math.random(), smoke);
        drift.set(
          smoke
            ? [
                speed * (0.05 + Math.random() * 0.3) - 0.15,
                0.12 + Math.random() * 0.42,
                0.5 + Math.random() * 0.25,
              ]
            : [-speed * (0.3 + Math.random() * 0.35), 0.1 + Math.random() * 0.26, 0.95],
          next * 3,
        );
        next = (next + 1) % count;
      }
      let any = false;
      for (let i = 0; i < count; i++) {
        const age = life.getX(i);
        if (age >= 1) continue;
        any = true;
        life.setX(i, Math.min(1, age + dt * drift[i * 3 + 2]));
        position.setX(i, position.getX(i) + drift[i * 3] * dt);
        position.setY(i, position.getY(i) + drift[i * 3 + 1] * dt);
        drift[i * 3] *= Math.exp(-1.5 * dt);
      }
      points.visible = any;
      position.needsUpdate = life.needsUpdate = any;
    },
  };
}

/* --------------------------------------------------------------- the room */

/**
 * What paint and chrome see: the sky of this stretch, the road, and the
 * photograph the bike is passing, on both sides of the road.
 */
export function createSurroundings(renderer: WebGLRenderer, shared: Shared) {
  const uniforms = {
    ...shared,
    uPhoto: { value: null as Texture | null },
    uSlide: { value: 0 },
    uShow: { value: 0 },
  };
  const scene = new Scene();
  const ball = new SphereGeometry(20, 32, 24);
  const material = new ShaderMaterial({
    uniforms,
    side: BackSide,
    vertexShader:
      "varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform sampler2D uPhoto;
      uniform vec3 uTop, uLow, uLand;
      uniform float uSlide, uShow, uNight;
      varying vec3 vD;
      void main() {
        vec3 d = normalize(vD);
        vec3 top = uTop * uTop, low = uLow * uLow, land = uLand * uLand;
        vec3 c = mix(low * 1.7, top * 1.5 + low * 0.18, smoothstep(0.0, 0.6, d.y));
        // Bright cloud overhead gives paint its long highlight.
        c += (vec3(1.0, 0.96, 0.9) + low) * smoothstep(0.62, 0.95, d.y) * mix(0.8, 0.34, uNight);
        vec3 sun = normalize(vec3(0.45, 0.42, 0.8)), last = normalize(vec3(0.5, 0.16, -0.85));
        vec3 warm = mix(low, vec3(1.0, 0.74, 0.45), 0.5);
        c += warm * (pow(max(dot(d, sun), 0.0), 40.0) * mix(8.0, 2.4, uNight) + pow(max(dot(d, sun), 0.0), 5.0) * 0.7);
        c += warm * (pow(max(dot(d, last), 0.0), 60.0) * 14.0 + pow(max(dot(d, last), 0.0), 8.0) * 1.6);
        if (uShow > 0.0) {
          vec2 at = vec2(0.5 + d.x * 0.42 + uSlide, (d.y + 0.04) / 0.72);
          float edge = smoothstep(0.0, 0.12, at.y) * smoothstep(1.0, 0.7, at.y) * smoothstep(0.02, 0.3, abs(d.z));
          vec3 photo = textureLod(uPhoto, clamp(at, 0.01, 0.99), 4.0).rgb;
          c = mix(c, photo * photo * 1.75, edge * uShow * 0.86);
        }
        vec3 floor_ = land * 0.6 + vec3(0.02) + (low * 0.16 + top * 0.10) * smoothstep(-1.0, 0.0, d.y);
        c = mix(floor_, c, smoothstep(-0.03, 0.02, d.y));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  scene.add(new Mesh(ball, material));
  const { target, film } = bakeReflections(renderer, scene, 128);
  return {
    texture: target.texture,
    uniforms,
    refresh: () => (film as CubeCamera).update(renderer, scene),
    dispose() {
      ball.dispose();
      material.dispose();
      target.dispose();
    },
  };
}

/** Colours as they are written in CSS, without conversion. */
export const raw = (hex: string) =>
  new Vector3(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
export const toColor = (v: Vector3, into: Color) => into.setRGB(v.x * v.x, v.y * v.y, v.z * v.z);
