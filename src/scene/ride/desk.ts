import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DepthTexture,
  DoubleSide,
  Group,
  HalfFloatType,
  InstancedMesh,
  LatheGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  type ShaderMaterialParameters,
  SpotLight,
  SRGBColorSpace,
  type Texture,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { createHelmet } from "./helmet";
import { loadParts } from "./parts";
import { loadPicture } from "./pictures";
import { CASTS, createSoftLight, type Glow } from "./softlight";

/**
 * THE DESK
 *
 * Where the ride begins: late at night, a laptop with code still open, coffee,
 * a journal, a compass, a roll of film, and the helmet waiting behind the
 * camera. It is built in centimetres around the spot below the lens; x is
 * right, z is towards the visitor.
 *
 * It is lit like a film: a large warm lamp from the left, the cold night
 * through the window behind, and the screen. Their light on the table is
 * gathered once by softlight.ts, the polished wood mirrors what stands on it,
 * and the picture is blurred by depth the way a fast lens does.
 *
 * Journal, pen, compass, plant and wood are scans, see scripts/desk.mjs.
 */
const NOISE = /* glsl */ `
float dHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float dNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dHash(i), dHash(i + vec2(1, 0)), f.x), mix(dHash(i + vec2(0, 1)), dHash(i + vec2(1, 1)), f.x), f.y);
}
`;

/** The part of the table that softlight.ts measures: corner, width and depth. */
const FIELD: [number, number, number, number] = [-84, -82, 168, 120];
/** The large lamp. */
const LAMP = new Vector3(-35, 38, -17);
/** Things on this layer are only seen in the polish of the table. */
const MIRRORED = 2;

const WOOD_VERTEX = /* glsl */ `
uniform mat4 uMirrored;
varying vec3 vAt;
varying vec4 vSeen;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0);
  vAt = p.xyz;
  vSeen = uMirrored * p;
  gl_Position = projectionMatrix * viewMatrix * p;
}
`;
/* Old walnut under worn varnish. */
const WOOD_FRAGMENT = /* glsl */ `
uniform sampler2D uWood, uSurface, uLight, uMirror;
uniform vec4 uField;
uniform vec3 uLamp;
varying vec3 vAt;
varying vec4 vSeen;
${NOISE}
void main() {
  vec2 uv = vAt.xz / 55.0;
  vec3 wood = texture2D(uWood, uv).rgb;
  vec3 s = texture2D(uSurface, uv).rgb;
  // The scan covers half a metre. Slow changes hide that it repeats.
  float slow = dNoise(vAt.xz * 0.021 + 3.0);
  wood = mix(vec3(dot(wood, vec3(0.3, 0.6, 0.1))), wood, 0.52) * (0.62 + 0.6 * slow);
  vec2 slope = (s.rg * 2.0 - 1.0) * 0.8;
  vec3 n = normalize(vec3(slope.x, 1.0, -slope.y));
  vec3 v = normalize(cameraPosition - vAt);
  vec3 light = texture2D(uLight, (vAt.xz - uField.xy) / uField.zw).rgb;
  // Fingers and cups have dulled the varnish in places.
  float dull = clamp(0.30 + s.b * 0.55 + (dNoise(vAt.xz * 0.09) - 0.5) * 0.4, 0.12, 1.0);
  float f = 0.035 + 0.965 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  // What stands on the table, drawn out towards us by the rough surface
  vec2 at = vSeen.xy / vSeen.w + n.xz * vec2(0.03, 0.05);
  vec3 r = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 7; i++) {
    float o = (float(i) - 3.0) / 3.0;
    float w = 1.0 - o * o * 0.8;
    r += textureLod(uMirror, at + vec2(sin(float(i) * 2.4) * 0.006, o * 0.034) * (0.35 + dull), 1.0 + dull * 1.6).rgb * w;
    total += w;
  }
  // Nothing is known of what lies outside the picture.
  vec2 rest = min(at, 1.0 - at);
  r = min(r / total, vec3(1.2)) * smoothstep(-0.02, 0.14, min(rest.x, rest.y));
  // The lamp itself, as a long soft sheen
  vec3 l = normalize(uLamp - vAt), h = normalize(l + v);
  float sheen = pow(max(dot(n, h), 0.0), mix(90.0, 14.0, dull)) * (1.3 - dull);
  vec3 c = wood * light;
  c += r * f * (1.15 - dull * 0.75);
  c += light * sheen * 0.16;
  gl_FragColor = vec4(c, 1.0);
}
`;

const PLAIN_VERTEX =
  "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
/* The night outside, far out of focus: every lamp of the town is a disc. */
const WINDOW_FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
${NOISE}
vec3 lamps(vec2 p, float size, float seed, float share) {
  vec2 cell = floor(p / size), f = fract(p / size);
  vec3 sum = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 id = cell + vec2(float(x), float(y));
    float own = dHash(id + seed);
    if (own > share) continue;
    vec2 at = vec2(float(x), float(y)) + 0.5 + (vec2(dHash(id + seed + 7.0), dHash(id + seed + 13.0)) - 0.5) * 0.9;
    float r = 0.26 + 0.16 * dHash(id + seed + 3.0);
    float d = length(f - at) / r;
    // A lens draws the edge of a disc a little brighter than its middle.
    float disc = smoothstep(1.0, 0.9, d) * (0.62 + 0.38 * smoothstep(0.5, 0.97, d));
    float kind = dHash(id + seed + 21.0);
    vec3 tint = kind < 0.62 ? vec3(1.0, 0.52, 0.20) : kind < 0.86 ? vec3(1.0, 0.80, 0.55) : vec3(0.55, 0.70, 1.0);
    float flicker = 0.9 + 0.1 * sin(uTime * (0.6 + own * 5.0) + own * 40.0);
    sum += tint * disc * (0.25 + dHash(id + seed + 31.0) * 0.9) * flicker;
  }
  return sum;
}
void main() {
  // Centimetres on the wall
  vec2 p = (vUv - 0.5) * vec2(420.0, 170.0);
  float x = p.x + 6.0;
  // Dusk is nearly over: a cold rest of light above the roofs
  vec3 c = mix(vec3(0.012, 0.018, 0.030), vec3(0.004, 0.007, 0.014), smoothstep(-40.0, 60.0, p.y));
  c += vec3(0.026, 0.015, 0.010) * exp(-pow((p.y + 34.0) / 22.0, 2.0));
  float street = exp(-pow((p.y + 26.0) / 17.0, 2.0));
  c += lamps(p, 8.5, 1.0, 0.16 + 0.5 * street) * (0.10 + 0.7 * street);
  c += lamps(p + 40.0, 14.0, 5.0, 0.10 + 0.24 * street) * (0.06 + 0.5 * street);
  // Frame and bars of the window, and the wall beside it
  float bar = min(abs(fract(x / 62.0) - 0.5) * 62.0, abs(p.y - 26.0) * 1.2);
  float open = smoothstep(1.3, 3.4, bar);
  c = mix(vec3(0.0045, 0.004, 0.0038), c, open);
  c = mix(c, vec3(0.006, 0.0050, 0.0045) * (1.0 + 2.0 * exp(-abs(x + 108.0) * 0.03)), smoothstep(-92.0, -96.0, x));
  gl_FragColor = vec4(c, 1.0);
}
`;

const FULL_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }
`;
/* Half the size, with the distance of every point beside its colour */
const GATHER_FRAGMENT = /* glsl */ `
uniform sampler2D uPicture, uDepth;
uniform vec2 uTexel, uClip;
varying vec2 vUv;
void main() {
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = (vec2(float(i & 1), float(i >> 1)) - 0.5) * uTexel;
    vec3 c = min(texture2D(uPicture, vUv + o).rgb, vec3(9.0));
    float w = 1.0 / (1.0 + max(c.r, max(c.g, c.b)));
    sum += c * w;
    total += w;
  }
  float z = texture2D(uDepth, vUv).r * 2.0 - 1.0;
  gl_FragColor = vec4(sum / total, 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x)));
}
`;
/* Depth of field. Every point collects what spreads over it: far things a lot,
   the surroundings of the camera hardly at all. Bright points become discs. */
const BLUR_FRAGMENT = /* glsl */ `
uniform sampler2D uSmall;
uniform vec2 uTexel;
uniform float uFocus, uSpread;
varying vec2 vUv;
float circle(float d) { return clamp(abs(1.0 - uFocus / d) - 0.045, 0.0, 1.0) * uSpread; }
void main() {
  vec4 mid = textureLod(uSmall, vUv, 0.0);
  float here = mid.a, own = circle(here);
  vec3 sum = mid.rgb;
  float total = 1.0, wide = own;
  // Neighbours differ evenly, which leaves less noise than chance does.
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 2.4;
  for (int i = 1; i < TAPS; i++) {
    float r = sqrt(float(i) / float(TAPS)) * uSpread;
    float a = float(i) * 2.39996 + turn;
    vec4 t = textureLod(uSmall, vUv + vec2(cos(a), sin(a)) * r * uTexel, 0.0);
    float spread = circle(t.a);
    // What is behind may not spill over what is in front.
    if (t.a > here) spread = min(spread, own * 1.6);
    float w = smoothstep(r - 1.4, r + 1.4, spread) * (1.0 + dot(t.rgb, vec3(0.5)));
    sum += t.rgb * w;
    wide += spread * w;
    total += w;
  }
  // How far this point is out of focus, in pixels of the sharp picture
  gl_FragColor = vec4(sum / total, max(own, wide / total));
}
`;
/* Sharp where the lens is in focus, blurred elsewhere, then graded. */
const PRINT_FRAGMENT = /* glsl */ `
uniform sampler2D uPicture, uBlur, uSmall;
uniform vec2 uTexel;
uniform float uFade, uTime;
varying vec2 vUv;
${NOISE}
void main() {
  vec4 blur = texture2D(uBlur, vUv);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854;
    blur += texture2D(uBlur, vUv + vec2(cos(a), sin(a)) * uTexel * (i % 2 == 0 ? 1.6 : 2.8));
  }
  blur /= 9.0;
  vec3 c = mix(texture2D(uPicture, vUv).rgb, blur.rgb, smoothstep(0.8, 3.2, blur.a));
  // Bright things bleed into the film around them.
  vec3 halo = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 1.0472 + 0.4;
    vec2 o = vec2(cos(a), sin(a)) * uTexel;
    halo += textureLod(uSmall, vUv + o * 26.0, 4.0).rgb + textureLod(uSmall, vUv + o * 70.0, 5.0).rgb;
  }
  halo /= 12.0;
  c += halo * vec3(0.17, 0.125, 0.10);
  // The lamp shows in the air.
  float across = vUv.x * 0.86 - (1.0 - vUv.y) * 0.62 + 0.04;
  float air = exp(-across * across * 9.0) * smoothstep(-0.1, 1.1, vUv.y) * (0.75 + 0.5 * dNoise(vUv * vec2(3.0, 5.0) + uTime * 0.03));
  c += vec3(0.030, 0.019, 0.011) * air;
  c *= uFade;
  // Corners fall off, the way they do with an old fast lens.
  vec2 q = vUv - 0.5;
  c *= 1.0 - dot(q, q) * 1.05;
  // Film: shadows a little cold, lights warm
  float lum = dot(c, vec3(0.25, 0.65, 0.10));
  c *= mix(vec3(0.90, 0.98, 1.12), vec3(1.05, 1.0, 0.94), smoothstep(0.0, 0.16, lum));
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  c = pow(c, vec3(0.4545)) + (dHash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.016;
  gl_FragColor = vec4(c, 1.0);
}
`;

/** What was being worked on. */
const CODE = `import { lens, road } from "./world";

// Little moments, on the road.
export async function ride(photos) {
  const camera = await lens.open({
    aperture: 1.4,
    focus: "whatever makes you stop",
  });

  for (const photo of photos) {
    await road.until(photo.inView);
    camera.turnTowards(photo);
    camera.press();
  }

  // Take the long way home.
  return road.keepGoing();
}

const helmet = desk.find("helmet");
if (evening && !raining) {
  helmet.wear();
  ride(await nextRoll());
}`;

/** `empty` lines come first, where a phone shows the title. */
function drawScreen(empty: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 800;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#0b0c0d";
  c.fillRect(0, 0, 1280, 800);
  c.fillStyle = "#121415";
  c.fillRect(0, 0, 1280, 44);
  c.fillRect(0, 44, 210, 756);
  c.fillStyle = "#0b0c0d";
  c.fillRect(210, 0, 190, 44);
  ["#5a5d5e", "#5a5d5e", "#5a5d5e"].forEach((dot, i) => {
    c.fillStyle = dot;
    c.beginPath();
    c.arc(26 + i * 24, 22, 7, 0, 7);
    c.fill();
  });
  c.font = "17px Consolas, Menlo, monospace";
  c.fillStyle = "#d9d5cb";
  c.fillText("ride.ts", 236, 28);
  ["src", "  world", "    lens.ts", "    road.ts", "    ride.ts", "  photos", "public", "README.md"].forEach(
    (t, i) => {
      c.fillStyle = i === 4 ? "#e8e4da" : "#74777a";
      if (i === 4) {
        c.fillStyle = "#24282a";
        c.fillRect(0, 70 + i * 32 - 4, 210, 32);
        c.fillStyle = "#e8e4da";
      }
      c.fillText(t, 20, 90 + i * 32);
    },
  );
  c.font = "23px Consolas, Menlo, monospace";
  const step = c.measureText("m").width;
  CODE.split("\n")
    .slice(empty / 2)
    .forEach((line, i) => {
      const y = 88 + (i + empty) * 30;
      c.fillStyle = "#44484a";
      c.fillText(String(i + 1).padStart(2), 232, y);
      let x = 290;
      for (const [word] of line.matchAll(/\/\/.*|"[^"]*"|[\w.]+|\s+|[^\w\s]/g)) {
        c.fillStyle = word.startsWith("//")
          ? "#6f746f"
          : word.startsWith('"')
            ? "#d8a56a"
            : /^(import|from|export|async|function|const|await|for|of|return|if)$/.test(word)
              ? "#e0b98c"
              : /^\d/.test(word)
                ? "#c9d2d6"
                : "#d9d5cb";
        c.fillText(word, x, y);
        x += word.length * step;
      }
    });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** The paper around a roll of film. */
function drawLabel() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#c9b48a";
  c.fillRect(0, 0, 1024, 512);
  c.fillStyle = "#17120e";
  c.fillRect(0, 0, 1024, 150);
  c.fillRect(0, 452, 1024, 60);
  c.fillStyle = "#a4421f";
  c.fillRect(0, 150, 1024, 14);
  for (const x of [40, 552]) {
    c.fillStyle = "#e6d5ae";
    c.font = "700 74px Arial, sans-serif";
    c.fillText("LONG WAY", x, 104);
    c.fillStyle = "#17120e";
    c.font = "700 190px Arial, sans-serif";
    c.fillText("400", x - 8, 352);
    c.font = "700 34px Arial, sans-serif";
    c.fillText("BLACK & WHITE FILM", x, 414);
    c.fillStyle = "#e6d5ae";
    c.font = "30px Consolas, monospace";
    c.fillText("135  36 EXP", x, 494);
  }
  // Print is never perfectly even.
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = i % 2 ? "rgba(255,240,210,.07)" : "rgba(20,10,0,.09)";
    c.fillRect((i * 397.3) % 1024, (i * 211.7) % 512, 1 + (i % 5), 1 + (i % 2));
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Film with its row of holes on both sides, as a mask. */
function drawHoles() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#fff";
  c.fillRect(0, 0, 512, 256);
  c.fillStyle = "#000";
  for (let i = 0; i < 12; i++)
    for (const y of [14, 220]) {
      c.beginPath();
      c.roundRect(12 + i * 42.6, y, 18, 22, 5);
      c.fill();
    }
  // The narrow tongue that goes into the camera first
  c.fillRect(300, 0, 212, 92);
  c.beginPath();
  c.arc(300, 60, 32, 0, 7);
  c.fill();
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

type Scan = "compass" | "needle" | "journal" | "pen" | "plant" | "pot";

/** `guest` is the camera of the visitor, in centimetres. It is only felt here: by light and in the mirror. */
export async function createDesk(renderer: WebGLRenderer, compact: boolean, room: Texture, guest: Object3D) {
  const size = compact ? "-small" : "";
  const picture = async (name: string, colour = false) => {
    const { texture } = await loadPicture(renderer, `/ride/${name}.webp`, {
      prepare: (t) => {
        t.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
        t.wrapS = t.wrapT = RepeatWrapping;
        t.anisotropy = compact ? 4 : 8;
      },
    });
    return texture;
  };
  const [scans, woodColor, woodSurface, map, normalMap, surface] = await Promise.all([
    loadParts<Scan>("/ride/desk.bin.gz"),
    picture(`wood-color${size}`, true),
    picture("wood-surface"),
    picture(`desk-color${size}`, true),
    picture("desk-normal"),
    picture("desk-surface"),
  ]);
  const scene = new Scene();
  scene.environment = room;
  scene.environmentIntensity = 0.34;
  scene.background = new Color(0x050505);
  const camera = new PerspectiveCamera(32, 1, 2, 260);
  const trash: Array<{ dispose(): void }> = [woodColor, woodSurface, map, normalMap, surface];
  const keep = <T extends { dispose(): void }>(thing: T) => {
    trash.push(thing);
    return thing;
  };
  const paint = (color: number, roughness: number, metalness = 0, more = {}) =>
    keep(new MeshPhysicalMaterial({ color, roughness, metalness, ...more }));
  const put = (
    parent: Object3D,
    geometry: Mesh["geometry"],
    material: Mesh["material"],
    x = 0,
    y = 0,
    z = 0,
  ) => {
    const mesh = new Mesh(keep(geometry), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.layers.enable(CASTS);
    parent.add(mesh);
    return mesh;
  };
  /** For what lets light through, or is light. */
  const airy = (mesh: Mesh) => {
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.layers.disable(CASTS);
    return mesh;
  };
  const slab = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 4, r);

  // ---------------------------------------------------------- Table and window
  const soft = createSoftLight(renderer, FIELD, compact);
  const mirror = new WebGLRenderTarget(4, 4, {
    type: HalfFloatType,
    minFilter: LinearMipmapLinearFilter,
    generateMipmaps: true,
  });
  const mirrored = new PerspectiveCamera();
  mirrored.layers.enable(MIRRORED);
  const woodUniforms = {
    uWood: { value: woodColor },
    uSurface: { value: woodSurface },
    uLight: { value: soft.texture },
    uMirror: { value: mirror.texture },
    uMirrored: { value: new Matrix4() },
    uField: { value: FIELD },
    uLamp: { value: LAMP },
  };
  const top = airy(
    put(
      scene,
      new PlaneGeometry(260, 150),
      keep(
        new ShaderMaterial({
          uniforms: woodUniforms,
          vertexShader: WOOD_VERTEX,
          fragmentShader: WOOD_FRAGMENT,
        }),
      ),
      0,
      0,
      -5,
    ),
  );
  top.rotation.x = -Math.PI / 2;
  const clock = { value: 0 };
  airy(
    put(
      scene,
      new PlaneGeometry(420, 170),
      keep(
        new ShaderMaterial({
          uniforms: { uTime: clock },
          vertexShader: PLAIN_VERTEX,
          fragmentShader: WINDOW_FRAGMENT,
        }),
      ),
      0,
      60,
      -92,
    ),
  );
  guest.traverse((thing) => thing.layers.set(MIRRORED));
  guest.traverse((thing) => thing.layers.enable(CASTS));
  scene.add(guest);

  // -------------------------------------------------------------------- Scans
  const scanned = keep(
    new MeshStandardMaterial({
      map,
      normalMap,
      aoMap: surface,
      roughnessMap: surface,
      metalnessMap: surface,
      roughness: 1,
      metalness: 1,
      side: DoubleSide,
    }),
  );
  const lay = (parent: Object3D, name: Scan, y = 0) => {
    const mesh = put(parent, scans.parts.get(name)!, scanned, 0, y, 0);
    mesh.scale.setScalar(scans.range);
    return mesh;
  };
  const compass = new Group();
  lay(compass, "compass");
  // It turns around its own middle, which is not that of the case.
  const needle = new Group();
  needle.position.set(-0.325, 0, 0.885);
  lay(needle, "needle").position.set(0.325, 0, -0.885);
  compass.add(needle);
  const notes = new Group();
  // Worn leather swallows light, even where it comes in flat.
  const leather = keep(
    new MeshPhysicalMaterial({ map, normalMap, roughness: 0.85, specularIntensity: 0.22 }),
  );
  lay(notes, "journal").material = leather;
  const pen = lay(notes, "pen", 2.5);
  pen.position.set(0.8, 2.5, 0.6);
  pen.rotation.y = 1.02;
  const plant = new Group();
  lay(plant, "pot");
  lay(plant, "plant");
  scene.add(compass, notes, plant);

  // ------------------------------------------------------------------- Laptop
  const laptop = new Group();
  scene.add(laptop);
  const alloy = paint(0x3a3b3d, 0.36, 0.9);
  const black = paint(0x08090a, 0.5);
  put(laptop, slab(31, 1.1, 21.5, 0.5), alloy, 0, 0.75, 0);
  put(laptop, new BoxGeometry(27.4, 0.06, 10.6), black, 0, 1.29, -3.6);
  put(laptop, slab(11, 0.05, 6.6, 0.02), paint(0x333436, 0.28, 0.8), 0, 1.31, 6.2);
  const keys: Array<[number, number, number]> = [];
  [14, 14, 14, 13, 12].forEach((count, row) => {
    for (let i = 0; i < count; i++) {
      const w = 26.8 / count;
      keys.push([-13.4 + w * (i + 0.5), -7.9 + row * 1.86, w - 0.26]);
    }
  });
  // Bottom row with its long bar
  let x = -13.4;
  for (const w of [1.9, 1.9, 1.9, 2.3, 10.2, 2.3, 1.9, 1.9, 2.5]) {
    keys.push([x + w / 2, 1.4, w - 0.26]);
    x += w;
  }
  const caps = new InstancedMesh(keep(slab(1, 0.32, 1.6, 0.1)), paint(0x101113, 0.62), keys.length);
  keys.forEach(([kx, kz, w], i) =>
    caps.setMatrixAt(i, new Matrix4().makeScale(w, 1, 1).setPosition(kx, 1.42, kz)),
  );
  caps.castShadow = caps.receiveShadow = true;
  laptop.add(caps);
  // Light between the keys
  put(
    laptop,
    new PlaneGeometry(27, 10.2),
    keep(new MeshBasicMaterial({ color: 0x3a3026 })),
    0,
    1.325,
    -3.4,
  ).rotation.x = -Math.PI / 2;
  const lid = new Group();
  lid.position.set(0, 1.2, -10.6);
  lid.rotation.x = -0.2;
  laptop.add(lid);
  put(lid, slab(31, 20.4, 0.55, 0.25), alloy, 0, 10.2, -0.3);
  put(lid, new PlaneGeometry(30.4, 19.8), black, 0, 10.2, 0.0);
  const code = keep(drawScreen(compact ? 10 : 0));
  const glow = put(
    lid,
    new PlaneGeometry(29.2, 18.25),
    keep(new MeshBasicMaterial({ map: code, color: new Color(1.7, 1.66, 1.6) })),
    0,
    10.35,
    0.03,
  );
  airy(glow);
  put(laptop, new CylinderGeometry(0.5, 0.5, 26, 20), black, 0, 1.15, -10.6).rotation.z = Math.PI / 2;

  // --------------------------------------------------------------------- Mug
  const mug = new Group();
  mug.position.set(-9.7, 0, -11.8);
  mug.rotation.y = 2.75;
  scene.add(mug);
  // Stoneware: a thick pale glaze with iron spots, bare clay at the foot
  const glaze = paint(0xffffff, 0.3, 0, { clearcoat: 0.7, clearcoatRoughness: 0.16, side: DoubleSide });
  glaze.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vClay;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvClay = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vClay;\n${NOISE}`)
      .replace(
        "#include <color_fragment>",
        /* glsl */ `
        vec2 around = vec2(atan(vClay.z, vClay.x) * 3.8, vClay.y);
        float edge = 1.7 + 0.35 * dNoise(around * 1.1) + 0.12 * dNoise(around * 5.0);
        float bare = smoothstep(edge + 0.06, edge - 0.06, vClay.y);
        float spots = smoothstep(0.80, 0.90, dNoise(around * 5.5)) * 0.75 + smoothstep(0.84, 0.92, dNoise(around * 13.0 + 9.0)) * 0.6;
        float rim = smoothstep(8.55, 8.95, vClay.y + 0.2 * dNoise(around * 2.0));
        vec3 pale = vec3(0.50, 0.44, 0.36) * (0.86 + 0.22 * dNoise(around * vec2(0.8, 2.6)));
        pale = mix(pale, vec3(0.12, 0.07, 0.04), clamp(spots, 0.0, 0.85));
        pale = mix(pale, vec3(0.24, 0.13, 0.07), rim * 0.8);
        diffuseColor.rgb = mix(pale, vec3(0.20, 0.13, 0.085) * (0.75 + 0.5 * dNoise(around * 17.0)), bare);`,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, 0.95, bare);")
      .replace(
        "#include <clearcoat_normal_fragment_begin>",
        "#include <clearcoat_normal_fragment_begin>\nclearcoatNormal = normalize(clearcoatNormal + 0.035 * (vec3(dNoise(around * 1.7), dNoise(around * 1.7 + 5.0), dNoise(around * 1.7 + 11.0)) - 0.5));",
      );
  };
  const outline = [
    [0, 0.3],
    [2.6, 0.3],
    [2.8, 0],
    [3.15, 0.05],
    [3.5, 0.5],
    [3.86, 1.6],
    [4, 3.4],
    [3.98, 6],
    [3.9, 8.6],
    [3.86, 8.88],
    [3.74, 8.98],
    [3.6, 8.88],
    [3.54, 8.5],
    [3.6, 5],
    [3.4, 1.6],
    [2.4, 0.8],
    [0, 0.75],
  ].map(([r, y]) => new Vector3(r, y, 0));
  const profile = new CatmullRomCurve3(outline, false, "centripetal").getPoints(90);
  put(
    mug,
    new LatheGeometry(
      profile.map(({ x, y }) => new Vector2(Math.max(0, x), y)),
      96,
    ),
    glaze,
  );
  const grip = new CatmullRomCurve3(
    [
      [-3.7, 7.5],
      [-4.9, 7.75],
      [-6.3, 7],
      [-6.75, 5.2],
      [-6, 3.4],
      [-4.7, 2.5],
      [-3.7, 2.35],
    ].map(([x, y]) => new Vector3(x, y, 0)),
  );
  // A strap rather than a ring, pressed on by hand
  put(mug, new TubeGeometry(grip, 48, 0.42, 20), glaze).scale.z = 1.7;
  const coffee = put(mug, new CylinderGeometry(3.6, 3.6, 0.05, 64), paint(0x160803, 0.06), 0, 7.5, 0);
  airy(coffee);
  const crema = new LatheGeometry(
    [new Vector2(3.59, 7.66), new Vector2(3.45, 7.56), new Vector2(3.18, 7.53)],
    64,
  );
  airy(put(mug, crema, paint(0x5b3216, 0.35)));
  const steam = put(
    scene,
    new PlaneGeometry(9, 17),
    keep(
      new ShaderMaterial({
        uniforms: { uTime: clock },
        transparent: true,
        depthWrite: false,
        vertexShader: PLAIN_VERTEX,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec2 vUv;
          ${NOISE}
          void main() {
            vec2 p = vUv;
            float rise = p.y * 2.4 - uTime * 0.22;
            p.x += (dNoise(vec2(p.x * 1.5, rise)) - 0.5) * 0.7 * p.y;
            float wisp = 1.0 - abs(dNoise(vec2(p.x * 5.0, rise * 1.3)) * 2.0 - 1.0);
            float a = pow(wisp, 3.0) * smoothstep(0.26, 0.0, abs(p.x - 0.5)) * smoothstep(0.0, 0.12, p.y) * smoothstep(1.0, 0.25, p.y);
            gl_FragColor = vec4(vec3(0.95, 0.70, 0.48), a * 0.17);
          }`,
      }),
    ),
    -9.7,
    15.6,
    -11.8,
  );
  airy(steam);

  // --------------------------------------- A roll of film and the lens cap
  const steel = paint(0xb8b4ac, 0.24, 1);
  const roll = new Group();
  scene.add(roll);
  const paper = paint(0xffffff, 0.36, 0.25, { map: keep(drawLabel()), clearcoat: 0.5 });
  const label = put(roll, new CylinderGeometry(1.235, 1.235, 4.06, 72, 1, true), paper, 0, 2.45, 0);
  // Crimped lids with the spool showing at both ends
  const crimp = [
    [0, 0.16],
    [0.42, 0.16],
    [0.46, 0.5],
    [0.6, 0.5],
    [0.62, 0.1],
    [1, 0.07],
    [1.08, 0.2],
    [1.27, 0.2],
    [1.31, 0.12],
    [1.31, -0.1],
    [1.24, -0.16],
  ]
    .reverse()
    .map(([r, y]) => new Vector2(r, y));
  put(roll, new LatheGeometry(crimp, 72), steel, 0, 4.52, 0);
  put(roll, new LatheGeometry(crimp, 72), steel, 0, 0.5, 0).rotation.x = Math.PI;
  const black2 = paint(0x0b0a0a, 0.95);
  put(roll, new CylinderGeometry(0.44, 0.44, 0.5, 24), black2, 0, 4.86, 0);
  // The film leaves through a slit lined with velvet.
  const leader = new PlaneGeometry(7, 3.5, 40, 1);
  const bent = leader.getAttribute("position");
  for (let i = 0; i < bent.count; i++) {
    const along = (bent.getX(i) + 3.5) / 7;
    const a = 0.35 + along * 1.5;
    bent.setXYZ(
      i,
      1.15 + Math.sin(a) * 3.6 - Math.sin(0.35) * 3.6,
      bent.getY(i) + 2.45,
      0.75 + (Math.cos(0.35) - Math.cos(a)) * 3.6,
    );
  }
  leader.computeVertexNormals();
  const film = paint(0x2c2219, 0.16, 0, {
    alphaMap: keep(drawHoles()),
    alphaTest: 0.5,
    side: DoubleSide,
    clearcoat: 0.8,
    clearcoatRoughness: 0.08,
  });
  const strip = put(roll, leader, film);
  const slit = put(roll, slab(0.5, 4, 0.5, 0.12), black2, 1.08, 2.45, 0.72);

  const cap = new Group();
  scene.add(cap);
  const grooves = [
    [0, 0.52],
    [1.28, 0.52],
    [1.31, 0.49],
    [1.34, 0.52],
    [1.62, 0.52],
    [1.66, 0.62],
    [1.92, 0.62],
    [2, 0.54],
    [2, 0.06],
    [1.95, 0],
  ]
    .reverse()
    .map(([r, y]) => new Vector2(r, y));
  const round = new LatheGeometry(grooves, 180);
  // Milled edge: every other line of the rim lies a little deeper.
  const line = round.getAttribute("position");
  for (let i = 0; i < line.count; i++)
    if (Math.floor(i / grooves.length) % 2 && i % grooves.length < 3)
      line.setXYZ(i, line.getX(i) * 0.972, line.getY(i), line.getZ(i) * 0.972);
  round.computeVertexNormals();
  put(cap, round, paint(0x141414, 0.46, 0.5));

  // ------------------------------------------------- The helmet, and books
  const hat = await createHelmet();
  trash.push(hat);
  hat.helmet.scale.setScalar(23);
  scene.add(hat.helmet);
  const books = new Group();
  books.position.set(47, 0, -62);
  books.rotation.y = -0.35;
  scene.add(books);
  [
    [24, 3.2, 17, 0x3b2a20],
    [22, 2.4, 16, 0x24292b],
    [23, 3.6, 16.5, 0x5a4a35],
    [19, 2, 14, 0x1d1b1a],
  ].reduce((y, [w, h, d, color], i) => {
    const book = put(books, slab(w, h, d, 0.15), paint(color, 0.8), 0, y + h / 2, 0);
    book.rotation.y = [0, 0.09, -0.06, 0.2][i];
    return y + h;
  }, 0);

  // -------------------------------------------------------------------- Light
  // The same lamp for everything that is not the table
  const lamp = new SpotLight(0xffbf88, 9500, 0, 0.72, 1, 2);
  lamp.position.copy(LAMP);
  lamp.target.position.set(0, 0, -2);
  lamp.castShadow = true;
  lamp.shadow.mapSize.setScalar(compact ? 1024 : 2048);
  lamp.shadow.camera.near = 10;
  lamp.shadow.camera.far = 150;
  lamp.shadow.bias = -0.0008;
  lamp.shadow.normalBias = 0.08;
  lamp.shadow.radius = 5;
  lamp.shadow.autoUpdate = false;
  lamp.shadow.needsUpdate = true;
  // A little of the lamp reaches the helmet.
  const fill = new PointLight(0xffc692, 700, 0, 2);
  fill.position.set(6, 34, -2);
  // The screen lights whatever stands before it, the night draws an edge.
  const screenLight = new PointLight(0xdfe4e6, 260, 60, 1.9);
  screenLight.position.set(-7, 10, -31);
  const night = new SpotLight(0x86a8ff, 6000, 0, 0.9, 1, 2);
  night.position.set(34, 44, -86);
  night.target.position.set(4, 4, -14);
  scene.add(lamp, lamp.target, fill, screenLight, night, night.target);

  /** Their light on the table, see softlight.ts. */
  const glows = (): Glow[] => {
    const lid = new Vector3(0, 11.5, -10.2).applyMatrix4(laptop.matrixWorld);
    const facing = new Vector3(0, 0.12, 1).transformDirection(laptop.matrixWorld);
    const share = compact ? 0.5 : 1;
    const towards = new Vector3(3, 0, 3).sub(LAMP).normalize();
    const right = new Vector3(0, 1, 0).cross(towards).normalize();
    return [
      {
        at: LAMP,
        right: right.clone().multiplyScalar(6),
        up: towards.clone().cross(right).multiplyScalar(6),
        towards,
        focus: 13,
        color: [15, 9.8, 5.9],
        points: 36 * share,
        fov: 118,
      },
      {
        at: lid.addScaledVector(facing, 0.5),
        right: new Vector3(13, 0, 0).applyQuaternion(laptop.quaternion),
        up: new Vector3(0, 7, 0),
        towards: facing,
        color: [0.5, 0.52, 0.55],
        points: 12 * share,
        fov: 130,
      },
      {
        at: new Vector3(18, 42, -84),
        right: new Vector3(34, 0, 0),
        up: new Vector3(0, 15, 0),
        towards: new Vector3(0, -0.42, 0.91),
        color: [2.2, 3.2, 5.4],
        points: 24 * share,
        fov: 110,
      },
      {
        at: new Vector3(),
        right: new Vector3(),
        up: new Vector3(),
        color: [0.17, 0.165, 0.18],
        points: 48 * share,
        fov: 62,
      },
    ];
  };

  // Dust in the light of the lamp
  const specks = compact ? 40 : 90;
  const cloud = keep(new BufferGeometry());
  cloud.setAttribute(
    "position",
    new BufferAttribute(
      Float32Array.from({ length: specks * 3 }, (_, i) => (Math.sin(i * 127.1 + 3) * 43758.5453) % 1),
      3,
    ),
  );
  const dustUniforms = { uTime: clock, uSize: { value: 1 } };
  const dust = new Points(
    cloud,
    keep(
      new ShaderMaterial({
        uniforms: dustUniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        vertexShader: /* glsl */ `
          uniform float uTime, uSize;
          varying float vLit;
          void main() {
            vec3 q = position * 0.5 + 0.5;
            float own = fract(q.x * 7.0 + q.y * 3.0);
            q = fract(q + vec3(0.004, 0.0025 - own * 0.004, 0.003) * uTime);
            vec3 p = vec3(-34.0 + q.x * 62.0, 2.0 + q.y * 26.0, -46.0 + q.z * 56.0);
            p.xz += vec2(sin(uTime * 0.21 + own * 40.0), cos(uTime * 0.17 + own * 30.0)) * 1.6;
            vec3 e = min(q, 1.0 - q);
            vLit = smoothstep(0.0, 0.1, min(e.x, min(e.y, e.z))) * (0.35 + 0.65 * own)
              * (0.55 + 0.45 * sin(uTime * (0.4 + own) + own * 60.0));
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
            gl_PointSize = uSize * (0.05 + 0.05 * own) / gl_Position.w;
          }`,
        fragmentShader: /* glsl */ `
          varying float vLit;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            gl_FragColor = vec4(vec3(1.0, 0.68, 0.40) * vLit * smoothstep(0.5, 0.1, d) * 0.55, 1.0);
          }`,
      }),
    ),
  );
  dust.frustumCulled = false;
  scene.add(dust);

  // --------------------------------------------------------- Picture and blur
  const depth = new DepthTexture(4, 4);
  const sharp = new WebGLRenderTarget(4, 4, {
    samples: compact ? 2 : 4,
    type: HalfFloatType,
    depthTexture: depth,
  });
  // The blur is soft anyway, so half the size is enough for it.
  const half = new WebGLRenderTarget(4, 4, {
    type: HalfFloatType,
    depthBuffer: false,
    minFilter: LinearMipmapLinearFilter,
    generateMipmaps: true,
  });
  const blurred = new WebGLRenderTarget(4, 4, {
    type: HalfFloatType,
    depthBuffer: false,
    minFilter: LinearFilter,
  });
  const print = new WebGLRenderTarget(4, 4, { depthBuffer: false });
  const texel = { value: new Vector2() };
  const gatherUniforms = {
    uPicture: { value: sharp.texture },
    uDepth: { value: depth },
    uTexel: texel,
    uClip: { value: new Vector2(camera.near, camera.far) },
  };
  const blurUniforms = {
    uSmall: { value: half.texture },
    uTexel: texel,
    uFocus: { value: 30 },
    uSpread: { value: 10 },
  };
  const printUniforms = {
    uPicture: gatherUniforms.uPicture,
    uBlur: { value: blurred.texture },
    uSmall: blurUniforms.uSmall,
    uTexel: texel,
    uFade: { value: 1 },
    uTime: clock,
  };
  const gatherScene = new Scene();
  const lensScene = new Scene();
  const printScene = new Scene();
  const sheet = keep(new PlaneGeometry(1, 1));
  const pass = (into: Scene, settings: ShaderMaterialParameters) => {
    const quad = new Mesh(
      sheet,
      keep(
        new ShaderMaterial({ vertexShader: FULL_VERTEX, depthTest: false, depthWrite: false, ...settings }),
      ),
    );
    quad.frustumCulled = false;
    into.add(quad);
  };
  pass(gatherScene, { uniforms: gatherUniforms, fragmentShader: GATHER_FRAGMENT });
  pass(lensScene, {
    defines: { TAPS: compact ? 24 : 40 },
    uniforms: blurUniforms,
    fragmentShader: BLUR_FRAGMENT,
  });
  pass(printScene, { uniforms: printUniforms, fragmentShader: PRINT_FRAGMENT });
  /** Side by side on a wide screen, one behind the other on a tall one. */
  let wide: boolean | null = null;
  const arrange = (now: boolean) => {
    wide = now;
    laptop.position.set(now ? -4 : 1.5, 0, now ? -28 : -36);
    laptop.rotation.y = now ? 0.09 : -0.06;
    // Nothing may stand between the lens and the visitor who walks up to it.
    notes.visible = now;
    notes.position.set(19.5, 0, -14.5);
    notes.rotation.y = -0.42;
    compass.position.set(now ? 11.6 : -8.6, 0, now ? 4.4 : 7);
    compass.scale.setScalar(0.82);
    compass.visible = now;
    compass.rotation.y = now ? -0.8 : 0.5;
    roll.position.set(now ? -12.6 : 1.6, now ? 0 : 1.3, now ? 3.4 : 11.6);
    // A narrow picture has no room for it to stand.
    roll.rotation.set(0, now ? -2.5 : 0.3, now ? 0 : -Math.PI / 2, "YXZ");
    strip.visible = slit.visible = now;
    // Its name always looks at the visitor.
    label.rotation.y = now ? -1.12 - roll.rotation.y : 0.4;
    cap.position.set(now ? -5.6 : -3.2, 0, now ? 9 : 8.6);
    plant.position.set(now ? 17 : -24, 0, now ? -60 : -50);
    hat.helmet.position.set(now ? 27 : 25, 11.6, now ? -38 : -34);
    hat.helmet.rotation.set(0, now ? -2.55 : -2.7, 0.3, "YXZ");
    lamp.shadow.needsUpdate = renderer.shadowMap.needsUpdate = true;
    scene.updateMatrixWorld();
  };
  arrange(innerWidth > innerHeight);
  await soft.slowly(scene, glows());
  const inverse = new Matrix4();
  const local = new Matrix4();
  const ahead = new Vector3();
  const flip = (v: Vector3) => v.setY(-v.y);
  const HALF = new Matrix4().makeTranslation(0.5, 0.5, 0.5).scale(new Vector3(0.5, 0.5, 0.5));

  return {
    scene,
    camera,
    /** Every step of the picture, for warming up. */
    steps: [
      [mirror, scene],
      [sharp, scene],
      [half, gatherScene],
      [blurred, lensScene],
      [print, printScene],
    ] as Array<[WebGLRenderTarget, Scene]>,
    texture: print.texture,
    /** Draws the desk as `eye` sees it. `place` leads from centimetres to the world of the camera. */
    render(
      eye: PerspectiveCamera,
      place: Matrix4,
      width: number,
      height: number,
      time: number,
      near: number,
    ) {
      if (eye.aspect > 1 !== wide) {
        arrange(eye.aspect > 1);
        soft.now(scene, glows());
      }
      const share = compact ? 0.76 : 0.8;
      const [w, h] = [Math.round(width * share), Math.round(height * share)];
      if (sharp.width !== w || sharp.height !== h) {
        sharp.setSize(w, h);
        half.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
        blurred.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
        mirror.setSize(Math.ceil(w / 3), Math.ceil(h / 3));
        print.setSize(w, h);
      }
      local.multiplyMatrices(inverse.copy(place).invert(), eye.matrixWorld);
      local.decompose(camera.position, camera.quaternion, camera.scale);
      camera.scale.setScalar(1);
      camera.aspect = eye.aspect;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      steam.rotation.y = Math.atan2(
        camera.position.x - steam.position.x,
        camera.position.z - steam.position.z,
      );
      clock.value = time;
      dustUniforms.uSize.value = h * camera.projectionMatrix.elements[5];
      // The needle never quite comes to rest.
      needle.rotation.y = Math.sin(time * 0.9) * 0.05 + Math.sin(time * 2.3) * 0.02;
      // Focus lies on the front of the camera, and gets shallower as we come closer.
      blurUniforms.uFocus.value = Math.max(4, camera.position.length() - 4);
      blurUniforms.uSpread.value = h * (0.017 + near * 0.022);
      printUniforms.uFade.value = 1 - near * 0.55;
      texel.value.set(1 / w, 1 / h);
      // What the table mirrors is seen from below it.
      flip(mirrored.position.copy(camera.position));
      flip(mirrored.up.set(0, 1, 0).applyQuaternion(camera.quaternion));
      mirrored.lookAt(flip(camera.getWorldDirection(ahead)).add(mirrored.position));
      mirrored.updateMatrixWorld();
      mirrored.projectionMatrix.copy(camera.projectionMatrix);
      mirrored.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      woodUniforms.uMirrored.value
        .multiplyMatrices(HALF, mirrored.projectionMatrix)
        .multiply(mirrored.matrixWorldInverse);
      top.visible = false;
      renderer.setRenderTarget(mirror);
      renderer.clear();
      renderer.render(scene, mirrored);
      top.visible = true;
      renderer.setRenderTarget(sharp);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(half);
      renderer.render(gatherScene, camera);
      renderer.setRenderTarget(blurred);
      renderer.render(lensScene, camera);
      renderer.setRenderTarget(print);
      renderer.render(printScene, camera);
    },
    dispose() {
      trash.forEach((thing) => thing.dispose());
      caps.dispose();
      soft.dispose();
      [lamp, night, screenLight, fill].forEach((light) => light.dispose());
      [mirror, sharp, half, blurred, print].forEach((target) => target.dispose());
      depth.dispose();
    },
  };
}
