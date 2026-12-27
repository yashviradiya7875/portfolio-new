import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  ExtrudeGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  Sprite,
  SpriteMaterial,
  Vector2,
  type Texture,
} from "three";

/**
 * THE ANATOMY OF AN INTERFACE
 *
 * One screen, taken apart into the four layers every project goes through:
 *
 *   0  IDEA        a sketch
 *   1  STRUCTURE   grid and wireframe
 *   2  CODE        an eye set in zeros and ones, seen through the finished page
 *   3  EXPERIENCE  the opening of this very site
 *
 * A point of light, the idea itself, travels from the first layer to the last.
 */

const { damp, lerp, clamp, smoothstep } = MathUtils;
const W = 3.2;
const H = 2;
const NAMES = ["Idea", "Structure", "Code", "Experience"];

type Layer = { at: [number, number, number]; size: number; glow: number };
type Arrangement = {
  turn: [number, number, number];
  /** Room it needs, in its own units, to stay inside its stage. */
  fit: [number, number];
  /** 1 = the layers are linked in a loop, 0 = stacked on guide lines. */
  loop: number;
  labels: number;
  layers: Layer[];
};

const stack = (gap: number, glow: number[], shift = 0): Layer[] =>
  glow.map((g, i) => ({
    at: [shift * (i - 1.5), -shift * 0.8 * (i - 1.5), (i - 1.5) * gap],
    size: 1,
    glow: g,
  }));

/** Some people see screens. */
const CLOSED: Arrangement = {
  turn: [-0.1, -0.34, 0.02],
  fit: [3.7, 3],
  loop: 0,
  labels: 0,
  layers: stack(0.07, [1, 1, 1, 1]),
};
/** How it works. */
const OPEN: Arrangement = {
  turn: [-1.02, 0, 0.62],
  fit: [4.5, 5.3],
  loop: 0,
  labels: 1,
  layers: stack(1.15, [1.15, 1.15, 1.25, 1.05]),
};
/** One arrangement for each dimension of the craft. */
const CRAFT: Arrangement[] = [
  // Design: the finished page in front, structure and sketch fanned out behind.
  {
    turn: [-0.14, -0.42, 0.03],
    fit: [4.7, 4.1],
    loop: 0,
    labels: 0,
    layers: stack(0.42, [0.75, 0.9, 0.7, 1.1], -0.26),
  },
  // Engineering: opened up, with the code layer pulled out of the stack.
  {
    turn: [-0.98, 0, 0.6],
    fit: [4.5, 5.3],
    loop: 0,
    labels: 1,
    layers: stack(1.15, [0.4, 0.7, 1.35, 0.5]).map((l, i) =>
      i === 2 ? { ...l, at: [0.42, -0.34, l.at[2]] } : l,
    ),
  },
  // Product thinking: no first or last layer, one connected loop.
  {
    turn: [-0.16, -0.26, 0.02],
    fit: [4.7, 3.5],
    loop: 1,
    labels: 1,
    layers: [
      { at: [-1.16, 0.84, 0], size: 0.6, glow: 1 },
      { at: [1.16, 0.84, 0], size: 0.6, glow: 1 },
      { at: [1.16, -0.84, 0], size: 0.6, glow: 1 },
      { at: [-1.16, -0.84, 0], size: 0.6, glow: 1 },
    ],
  },
];

/* --------------------------------------------------------------- Drawings */

const BONE = "#f1f0ec";
const GLASS = "rgba(17,19,19,.86)";

function drawing(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void, base = 1600) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext("2d")!;
  c.scale(width / base, width / base);
  draw(c);
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

function sheet(c: CanvasRenderingContext2D, fill: string) {
  c.beginPath();
  c.roundRect(0, 0, 1600, 1000, 45);
  c.clip();
  c.fillStyle = fill;
  c.fillRect(0, 0, 1600, 1000);
}

function drawIdea(c: CanvasRenderingContext2D) {
  sheet(c, GLASS);
  let seed = 11;
  const wobble = (amount: number) => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647 - 0.5) * amount;
  };
  c.strokeStyle = BONE;
  c.lineCap = c.lineJoin = "round";
  /** A line by hand: drawn twice, never quite the same. */
  const hand = (point: (t: number) => [number, number], steps: number, width = 6) => {
    for (let pass = 0; pass < 2; pass++) {
      c.globalAlpha = pass ? 0.4 : 0.92;
      c.lineWidth = width;
      c.beginPath();
      for (let i = 0; i <= steps; i++) {
        const [x, y] = point(i / steps);
        c.lineTo(x + wobble(7), y + wobble(7));
      }
      c.stroke();
    }
  };
  const line = (x1: number, y1: number, x2: number, y2: number, width?: number) =>
    hand((t) => [lerp(x1, x2, t), lerp(y1, y2, t)], 9, width);
  const box = (x: number, y: number, w: number, h: number) => {
    line(x - 8, y, x + w + 10, y);
    line(x + w, y - 10, x + w, y + h + 8);
    line(x + w + 8, y + h, x - 10, y + h);
    line(x, y + h + 6, x, y - 8);
  };
  box(110, 110, 1380, 560);
  // The eye, before it was made of anything.
  hand((t) => [330 + t * 940, 390 - Math.sin(t * Math.PI) * 215], 26, 8);
  hand((t) => [330 + t * 940, 390 + Math.sin(t * Math.PI) * 190], 26, 8);
  hand((t) => [800 + Math.cos(t * 6.6) * 150, 385 + Math.sin(t * 6.6) * 150], 26, 8);
  hand((t) => [800 + Math.cos(t * 24) * 58 * t, 385 + Math.sin(t * 24) * 58 * t], 50, 8);
  // Something to say, something to do.
  hand((t) => [120 + t * 620, 780 + Math.sin(t * 38) * 24], 60, 8);
  hand((t) => [120 + t * 440, 880 + Math.sin(t * 30) * 22], 50, 8);
  box(1130, 780, 330, 110);
  line(960, 835, 1100, 835);
  line(1062, 806, 1100, 835);
  line(1100, 835, 1062, 866);
}

function drawStructure(c: CanvasRenderingContext2D) {
  sheet(c, GLASS);
  c.strokeStyle = BONE;
  for (let i = 0; i < 12; i++) {
    c.fillStyle = "rgba(241,240,236,.055)";
    c.fillRect(80 + i * 121, 0, 98, 1000);
  }
  c.lineWidth = 1.5;
  c.globalAlpha = 0.22;
  c.beginPath();
  for (let y = 40; y < 1000; y += 40) {
    c.moveTo(0, y);
    c.lineTo(1600, y);
  }
  c.stroke();
  c.globalAlpha = 0.95;
  c.lineWidth = 4;
  const box = (x: number, y: number, w: number, h: number, crossed = false) => {
    c.strokeRect(x, y, w, h);
    if (crossed) {
      c.save();
      c.globalAlpha = 0.5;
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + w, y + h);
      c.moveTo(x + w, y);
      c.lineTo(x, y + h);
      c.stroke();
      c.restore();
    }
    c.fillStyle = BONE;
    for (const [px, py] of [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ])
      c.fillRect(px - 9, py - 9, 18, 18);
  };
  box(80, 40, 219, 40);
  box(1301, 40, 219, 40);
  box(80, 120, 1440, 540, true);
  box(80, 720, 824, 100);
  box(80, 840, 703, 100);
  box(1167, 840, 353, 100);
}

function drawExperience(c: CanvasRenderingContext2D, family: string) {
  sheet(c, "rgba(9,10,10,.95)");
  // The picture is a window: what fills it is the code underneath.
  c.save();
  c.globalCompositeOperation = "destination-out";
  c.beginPath();
  c.roundRect(80, 120, 1440, 540, 18);
  c.fill();
  c.restore();
  c.fillStyle = BONE;
  c.textBaseline = "middle";
  c.font = `600 34px ${family}`;
  const name = document.querySelector<HTMLMetaElement>("meta[name=author]")?.content ?? "";
  c.fillText(name.toUpperCase(), 80, 62);
  c.textAlign = "right";
  c.font = `400 32px ${family}`;
  c.fillText("Let’s Talk", 1520, 62);
  c.textAlign = "left";
  c.font = `600 150px ${family}`;
  c.letterSpacing = "-8px";
  c.fillText("I SEE", 74, 768);
  c.fillText("POSSIBILITIES.", 74, 900);
  c.letterSpacing = "0px";
  c.beginPath();
  c.roundRect(1212, 846, 308, 92, 46);
  c.fill();
  c.fillStyle = "#080909";
  c.textAlign = "center";
  c.font = `500 34px ${family}`;
  c.fillText("Explore", 1366, 893);
}

/* ---------------------------------------------------------------- Shaders */

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const PLATE = /* glsl */ `
uniform sampler2D uMap;
uniform float uGlow, uSheen;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uMap, vUv);
  float band = smoothstep(0.42, 0.0, abs(vUv.x + vUv.y * 0.5 - uSheen));
  gl_FragColor = vec4(c.rgb * uGlow + band * 0.05, c.a);
}`;

const CODE = /* glsl */ `
uniform sampler2D uMap;
uniform float uGlow, uSheen, uTime, uBlink;
uniform vec2 uLook, uGrid;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

/* How bright the picture is at a point of the layer: an eye, looking around. */
float eye(vec2 p) {
  float arch = max(0.0, 1.0 - pow(abs(p.x) / 1.16, 2.0));
  float top = 0.47 * arch * uBlink - 0.03 * (1.0 - uBlink);
  float low = -0.38 * arch;
  float inside = smoothstep(-0.02, 0.03, top - p.y) * smoothstep(-0.02, 0.03, p.y - low) * step(abs(p.x), 1.16);
  vec2 q = p - uLook;
  float r = length(q), a = atan(q.y, q.x);
  float strands = 0.5 + 0.5 * sin(a * 23.0 + sin(a * 7.0) * 2.0 + r * 9.0);
  float iris = mix(0.3, 0.85, strands) * smoothstep(0.15, 0.3, r) * smoothstep(0.4, 0.33, r);
  float white = 0.36 * smoothstep(0.41, 0.46, r) * (1.0 - 0.45 * abs(p.x));
  float light = iris + white;
  light = max(light, smoothstep(0.075, 0.05, length(q - vec2(-0.11, 0.13))));
  light *= mix(0.45, 1.0, smoothstep(0.0, 0.17, top - p.y));
  float lids = max(smoothstep(0.045, 0.0, abs(p.y - top)), 0.7 * smoothstep(0.03, 0.0, abs(p.y - low))) * step(abs(p.x), 1.2);
  float crease = 0.42 * smoothstep(0.04, 0.0, abs(p.y - 0.55 * arch - 0.05)) * smoothstep(1.1, 0.7, abs(p.x));
  return max(light * inside, max(lids, crease));
}
void main() {
  vec2 cell = vUv * uGrid;
  vec2 id = floor(cell);
  vec2 middle = (id + 0.5) / uGrid;
  float light = eye((middle - vec2(0.5, 0.61)) * vec2(3.2, 2.0));
  float chance = hash(id);
  float bit = step(0.5, hash(id + floor(uTime * (0.25 + chance) + chance * 9.0)));
  light = max(light, 0.07 + 0.09 * step(0.8, chance));
  vec2 inGlyph = fract(cell);
  vec2 smoothly = cell / vec2(2.0, 1.0);
  float ink = textureGrad(uMap, vec2((bit + inGlyph.x) * 0.5, inGlyph.y), dFdx(smoothly), dFdy(smoothly)).r;
  // Bright places also glow between the digits, so the eye reads from afar.
  float value = light * (ink * 1.7 + 0.24);
  vec2 edge = abs(vUv - 0.5) * vec2(3.2, 2.0) - vec2(1.6, 1.0) + 0.09;
  float shape = 1.0 - smoothstep(0.085, 0.09, length(max(edge, 0.0)));
  float band = smoothstep(0.42, 0.0, abs(vUv.x + vUv.y * 0.5 - uSheen));
  gl_FragColor = vec4(vec3(0.055, 0.06, 0.06) + vec3(1.0, 0.985, 0.95) * value * uGlow + band * 0.04, shape * mix(0.86, 1.0, clamp(value, 0.0, 1.0)));
}`;

/* ------------------------------------------------------------------ Build */

function rimGeometry() {
  const outline = (path: Shape | Path, inset: number) => {
    const x = W / 2 - inset;
    const y = H / 2 - inset;
    const r = 0.09 - inset;
    path.moveTo(-x + r, -y);
    path.lineTo(x - r, -y);
    path.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
    path.lineTo(x, y - r);
    path.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
    path.lineTo(-x + r, y);
    path.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
    path.lineTo(-x, -y + r);
    path.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
    return path;
  };
  const shape = outline(new Shape(), -0.012) as Shape;
  shape.holes.push(outline(new Path(), 0.008));
  const geometry = new ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false, curveSegments: 6 });
  geometry.translate(0, 0, -0.035);
  return geometry;
}

const TAG = { width: 1.64, height: 0.205 };

const CORNERS = [
  [-W / 2, -H / 2],
  [W / 2, -H / 2],
  [W / 2, H / 2],
  [-W / 2, H / 2],
];

export type AnatomyState = {
  /** The dimension of the craft on show, or null while telling the story. */
  craft: number | null;
  /** The layer to single out, -1 for none. */
  layer: number;
  /** 0 = a finished screen, 1 = taken apart. */
  open: number;
  /** Where the eye looks, -1..1. */
  look: { x: number; y: number };
};

export function createAnatomy(compact: boolean, sparkMap: Texture) {
  const style = getComputedStyle(document.documentElement);
  const sans = style.getPropertyValue("--font-geist-sans").trim() || "Arial, sans-serif";
  const mono = style.getPropertyValue("--font-geist-mono").trim() || "monospace";
  const w = compact ? 1024 : 1600;
  const h = w * (H / W);

  const digits = drawing(
    128,
    96,
    (c) => {
      c.fillStyle = "#000";
      c.fillRect(0, 0, 128, 96);
      c.fillStyle = "#fff";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = `600 88px ${mono}`;
      c.fillText("0", 32, 52);
      c.fillText("1", 96, 52);
    },
    128,
  );
  const pages = [
    drawing(w, h, drawIdea),
    drawing(w, h, drawStructure),
    digits,
    drawing(w, h, (c) => drawExperience(c, sans)),
  ];

  const group = new Group();
  const plane = new PlaneGeometry(W, H);
  const rim = rimGeometry();
  const metal = new MeshStandardMaterial({ color: 0xd9dad6, metalness: 1, roughness: 0.3 });

  const layers = pages.map((map, i) => {
    const uniforms = {
      uMap: { value: map },
      uGlow: { value: 1 },
      uSheen: { value: 0 },
      uTime: { value: 0 },
      uBlink: { value: 1 },
      uLook: { value: new Vector2() },
      uGrid: { value: compact ? new Vector2(56, 22) : new Vector2(76, 30) },
    };
    const material = new ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: i === 2 ? CODE : PLATE,
      transparent: true,
    });
    const label = new CanvasTexture(
      drawing(
        512,
        64,
        (c) => {
          c.fillStyle = BONE;
          c.textBaseline = "middle";
          c.font = `400 42px ${mono}`;
          c.fillText(NAMES[i], 2, 34);
        },
        512,
      ).image,
    );
    label.anisotropy = 8;
    const labelMaterial = new SpriteMaterial({
      map: label,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const layer = new Group();
    const page = new Mesh(plane, material);
    const frame = new Mesh(rim, metal);
    // The name always faces the visitor, in the gap above the outer corner.
    const name = new Sprite(labelMaterial);
    name.scale.set(TAG.width, TAG.height, 1);
    name.position.set(-W / 2, H / 2, 0);
    // Glass has to be drawn from the back to the front.
    page.renderOrder = i * 2 + 1;
    name.renderOrder = 11;
    layer.add(frame, page, name);
    group.add(layer);
    return { layer, name, uniforms, material, label, labelMaterial, glow: 1 };
  });

  // In the loop the finished page stands alone, so it brings its own picture.
  const picture = new Mesh(plane, layers[2].material);
  picture.position.z = -0.012;
  picture.renderOrder = 6;
  layers[3].layer.add(picture);

  const wire = (segments: number) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(segments * 6), 3));
    const material = new LineBasicMaterial({
      color: 0xf1f0ec,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const lines = new LineSegments(geometry, material);
    lines.frustumCulled = false;
    lines.renderOrder = 9;
    group.add(lines);
    return { geometry, material, lines };
  };
  const guides = wire(12);
  const links = wire(4);

  const sparkMaterial = new SpriteMaterial({
    map: sparkMap,
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });
  const spark = new Sprite(sparkMaterial);
  spark.renderOrder = 10;
  group.add(spark);

  let shown: { turn: number[]; fit: number[]; loop: number; labels: number } | null = null;

  /** Moves every layer to where it belongs. Returns the room it needs. */
  const update = (dt: number, time: number, state: AnatomyState, lean: { x: number; y: number }) => {
    const chosen = state.craft === null ? null : CRAFT[state.craft];
    const open = smoothstep(state.open, 0, 1);
    const from = chosen ?? CLOSED;
    const to = chosen ?? OPEN;
    const mix = (a: number, b: number) => lerp(a, b, open);
    const goal = {
      turn: from.turn.map((v, i) => mix(v, to.turn[i])),
      fit: from.fit.map((v, i) => mix(v, to.fit[i])),
      loop: mix(from.loop, to.loop),
      labels: chosen ? chosen.labels : smoothstep(state.open, 0.55, 0.95),
    };
    const k = 4.6;
    const first = !shown;
    const ease = (a: number, b: number) => (first ? b : damp(a, b, k, dt));
    const s = (shown ??= { ...goal, turn: [...goal.turn], fit: [...goal.fit] });
    for (let i = 0; i < 3; i++) s.turn[i] = ease(s.turn[i], goal.turn[i]);
    for (let i = 0; i < 2; i++) s.fit[i] = ease(s.fit[i], goal.fit[i]);
    s.loop = ease(s.loop, goal.loop);
    s.labels = ease(s.labels, goal.labels);
    picture.visible = s.loop > 0.6;

    group.rotation.set(
      s.turn[0] + lean.x * 0.35,
      s.turn[1] + lean.y * 0.35,
      s.turn[2] + Math.sin(time * 0.3) * 0.012,
    );

    // The light walks from layer to layer, and round again once they form a loop.
    const steps = s.loop > 0.5 ? 4 : 3;
    const walk = (time * 0.42) % steps;
    const step = Math.floor(walk);
    const apart = clamp(Math.max(s.labels, s.loop), 0, 1);

    layers.forEach((l, i) => {
      const a = from.layers[i];
      const b = to.layers[i];
      const p = l.layer.position;
      p.set(
        ease(p.x, mix(a.at[0], b.at[0])),
        ease(p.y, mix(a.at[1], b.at[1])),
        ease(p.z, mix(a.at[2], b.at[2])),
      );
      l.layer.scale.setScalar(ease(l.layer.scale.x, mix(a.size, b.size)));
      l.glow = ease(l.glow, state.layer < 0 ? mix(a.glow, b.glow) : i === state.layer ? 1.5 : 0.28);
      const distance = Math.min(Math.abs(walk - i), s.loop > 0.5 ? 4 - Math.abs(walk - i) : 9);
      l.uniforms.uGlow.value = l.glow * (1 + 0.22 * apart * Math.max(0, 1 - distance * 2));
      l.uniforms.uSheen.value = 0.75 + lean.y * 2.4 - lean.x + Math.sin(time * 0.25 + i) * 0.12;
      l.uniforms.uTime.value = time;
      l.labelMaterial.opacity = s.labels;
      const { x: size } = l.layer.scale;
      l.name.scale.set(TAG.width / size, TAG.height / size, 1);
      l.name.center.set(lerp(0.03, 0, s.loop), 0.5 - lerp(0.33, 0.17, s.loop) / TAG.height);
    });
    const code = layers[2].uniforms;
    code.uLook.value.set(
      damp(code.uLook.value.x, state.look.x * 0.34, 5, dt),
      damp(code.uLook.value.y, state.look.y * 0.09 + 0.02, 5, dt),
    );
    // One blink every few seconds.
    const beat = time % 6.4;
    code.uBlink.value = beat < 0.34 ? Math.abs(Math.cos((beat / 0.34) * Math.PI)) : 1;

    const at = guides.geometry.attributes.position as BufferAttribute;
    const corner = (i: number, c: number, v: number) => {
      const { position: p, scale } = layers[i].layer;
      at.setXYZ(v, p.x + CORNERS[c][0] * scale.x, p.y + CORNERS[c][1] * scale.x, p.z);
    };
    for (let gap = 0; gap < 3; gap++) {
      for (let c = 0; c < 4; c++) {
        corner(gap, c, (gap * 4 + c) * 2);
        corner(gap + 1, c, (gap * 4 + c) * 2 + 1);
      }
    }
    at.needsUpdate = true;
    guides.material.opacity = 0.3 * s.labels * clamp(1 - s.loop * 3, 0, 1);
    guides.lines.visible = guides.material.opacity > 0.01;

    const via = links.geometry.attributes.position as BufferAttribute;
    for (let i = 0; i < 4; i++) {
      const a = layers[i].layer.position;
      const b = layers[(i + 1) % 4].layer.position;
      via.setXYZ(i * 2, a.x, a.y, a.z - 0.06);
      via.setXYZ(i * 2 + 1, b.x, b.y, b.z - 0.06);
    }
    via.needsUpdate = true;
    links.material.opacity = 0.7 * clamp(s.loop * 3 - 2, 0, 1);
    links.lines.visible = links.material.opacity > 0.01;

    // Stacked, it climbs the front corner. In the loop it runs along the links.
    const a = layers[step].layer.position;
    const b = layers[(step + 1) % 4].layer.position;
    const t = walk - step;
    const side = 1 - s.loop;
    spark.position.set(
      lerp(a.x, b.x, t) - (W / 2) * side,
      lerp(a.y, b.y, t) - (H / 2) * side,
      lerp(a.z, b.z, t) - 0.05 * s.loop,
    );
    const ends = steps === 3 ? clamp(Math.min(walk, 3 - walk) * 4, 0, 1) : 1;
    sparkMaterial.opacity = apart * ends;
    spark.scale.setScalar(0.62);
    return s.fit;
  };

  return {
    group,
    update,
    textures: [...pages, ...layers.map((l) => l.label)],
    dispose() {
      [
        plane,
        rim,
        metal,
        guides.geometry,
        guides.material,
        links.geometry,
        links.material,
        sparkMaterial,
      ].forEach((part) => part.dispose());
      pages.forEach((page) => page.dispose());
      layers.forEach((l) => {
        l.material.dispose();
        l.label.dispose();
        l.labelMaterial.dispose();
      });
    },
  };
}
