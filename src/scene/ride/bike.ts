import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  Path,
  Shape,
  ExtrudeGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Quaternion,
  Vector3,
  Vector4,
  NoColorSpace,
  SRGBColorSpace,
  type Material,
  type WebGLRenderer,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { createHelmet } from "./helmet";
import { loadParts } from "./parts";
import { loadPicture } from "./pictures";

/**
 * The bike and the traveller.
 *
 * A neo-retro roadster with the proportions of the TVS Ronin, measured from
 * photographs and modelled here part by part. No maker's image, mesh or logo is
 * used. It faces +x, stands on y = 0, and one unit is the radius of a wheel.
 *
 * Traveller and helmet are the owner's models, see createTraveller and helmet.ts.
 */
type P = [number, number, number];
/** x, centre y, half height, half width. */
type Section = [number, number, number, number];

const physical = (color: number, roughness: number, metalness = 0, more = {}) =>
  new MeshPhysicalMaterial({ color, roughness, metalness, side: DoubleSide, ...more });

function createMaterials() {
  const base = {
    paint: worn(physical(0xa98a5e, 0.4, 0.55, { clearcoat: 1, clearcoatRoughness: 0.06 }), {
      dust: 0.2,
      smudge: 0.16,
    }),
    stripe: worn(physical(0x5d3d1c, 0.5, 0.4, { clearcoat: 1, clearcoatRoughness: 0.07 }), { smudge: 0.16 }),
    satin: worn(physical(0x0c0c0d, 0.4, 0.4, { clearcoat: 0.35, clearcoatRoughness: 0.35 }), {
      dust: 0.22,
      smudge: 0.3,
    }),
    plastic: worn(physical(0x111112, 0.62), { dust: 0.3, smudge: 0.25, grain: 0.0012 }),
    engine: worn(physical(0x1a1a1b, 0.5, 0.6), { dust: 0.32, smudge: 0.35, grain: 0.0016 }),
    fins: worn(physical(0x77787a, 0.36, 0.95), { dust: 0.24, smudge: 0.35 }),
    steel: worn(physical(0xc4c5c6, 0.24, 1), { dust: 0.2, smudge: 0.3 }),
    chrome: worn(physical(0xf3f3f1, 0.07, 1), { dust: 0.25, smudge: 0.12 }),
    disc: worn(physical(0xa9aaab, 0.3, 1), { dust: 0.2, smudge: 0.3 }),
    gold: worn(physical(0xb98a2c, 0.34, 0.95), { dust: 0.4, smudge: 0.2 }),
    rubber: worn(physical(0x101010, 0.86), { dust: 0.16, smudge: 0.2, grain: 0.0012 }),
    leather: worn(physical(0x17140f, 0.5, 0, { clearcoat: 0.12, clearcoatRoughness: 0.5 }), {
      smudge: 0.3,
      folds: 0.01,
      grain: 0.002,
    }),
    canvas: worn(physical(0x4a3f2f, 0.93), { folds: 0.022, grain: 0.0016, thread: 64 }),
    strap: worn(physical(0x1b1712, 0.8), { grain: 0.003, thread: 60 }),
    visor: physical(0x07080a, 0.04, 0.55, { clearcoat: 1, clearcoatRoughness: 0.02 }),
    glass: physical(0x000000, 0.03, 0, { transparent: true, opacity: 0.1, depthWrite: false }),
    reflector: physical(0x8a8b8d, 0.12, 1, { emissive: 0xffd9a0, emissiveIntensity: 0.5 }),
    lamp: new MeshBasicMaterial({ color: new Color(0xfff0d0).multiplyScalar(1.7) }),
    tail: physical(0x7a0a06, 0.25, 0, { emissive: 0xff2410, emissiveIntensity: 1.3, clearcoat: 1 }),
    amber: physical(0x9a4a06, 0.25, 0, { emissive: 0xff7a10, emissiveIntensity: 0.35, clearcoat: 1 }),
    red: physical(0x9e1410, 0.45),
    plate: worn(physical(0xe8e6de, 0.5), { dust: 0.4, smudge: 0.2 }),
  };
  /** What a turning wheel smears: the solid version fades while a ring appears. */
  const fade = (material: MeshPhysicalMaterial) => {
    const copy = material.clone();
    copy.onBeforeCompile = material.onBeforeCompile;
    copy.customProgramCacheKey = material.customProgramCacheKey;
    copy.transparent = true;
    copy.forceSinglePass = true;
    return copy;
  };
  const smear = (color: number, roughness: number, metalness: number) =>
    physical(color, roughness, metalness, {
      transparent: true,
      opacity: 0,
      depthWrite: false,
      forceSinglePass: true,
    });
  return {
    ...base,
    knobs: fade(base.rubber),
    spokes: fade(base.satin),
    drilled: fade(base.disc),
    knobSmear: smear(0x17150f, 0.95, 0),
    spokeSmear: smear(0x141414, 0.5, 0.5),
    discSmear: smear(0x8a8b8c, 0.35, 0.9),
  };
}
/**
 * Nothing on the road stays clean. Every surface gets uneven polish, dust that
 * gathers low down, and cloth and leather get folds and grain.
 */
type Wear = {
  /** Dust near the ground, 0..1. */
  dust?: number;
  /** Uneven polish. */
  smudge?: number;
  /** Depth of large folds and of fine grain. */
  folds?: number;
  grain?: number;
  /** Threads per unit, coloured one by one. */
  thread?: number;
  /** Size of the coordinates, for packed models. */
  unit?: number;
  /** Strength of the wind, and how far its waves have come. */
  wind?: { value: Vector2 };
};
function worn<T extends MeshStandardMaterial>(material: T, wear: Wear) {
  const uniforms = {
    uWear: { value: new Vector4(wear.dust ?? 0, wear.smudge ?? 0, wear.folds ?? 0, wear.grain ?? 0) },
    uThread: { value: wear.thread ?? 0 },
    uUnit: { value: wear.unit ?? 1 },
    uWind: wear.wind ?? { value: new Vector2() },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWorn;\nuniform float uUnit;\nuniform vec2 uWind;",
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        vWorn = position * uUnit;
        // Loose cloth beats in the wind of the ride, most of all behind the back.
        if (uWind.x > 0.0) {
          float loose = 0.35 + smoothstep(-0.9, -1.6, vWorn.x) + 0.5 * smoothstep(0.5, 1.0, abs(vWorn.z));
          float beat = sin(vWorn.x * 7.0 + vWorn.y * 5.0 + uWind.y) + 0.6 * sin(vWorn.y * 13.0 - vWorn.z * 8.0 + uWind.y * 1.7);
          transformed += objectNormal * beat * loose * uWind.x * 0.016 / uUnit;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        varying vec3 vWorn;
        uniform vec4 uWear;
        uniform float uThread;
        float wHash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float wNoise(vec3 x) {
          vec3 i = floor(x), f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(wHash(i), wHash(i + vec3(1, 0, 0)), f.x), mix(wHash(i + vec3(0, 1, 0)), wHash(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(wHash(i + vec3(0, 0, 1)), wHash(i + vec3(1, 0, 1)), f.x), mix(wHash(i + vec3(0, 1, 1)), wHash(i + vec3(1, 1, 1)), f.x), f.y),
            f.z);
        }
        float wCloud = 0.5, wDirt = 0.0;
        /* Folds are creases: sharp valleys between soft rolls. */
        float wHeight(vec3 p) {
          float h = 0.0;
          if (uWear.z > 0.0) {
            vec3 q = p * vec3(2.2, 3.1, 2.2) + wNoise(p * 2.0) * 1.7;
            h += (1.0 - abs(wNoise(q) * 2.0 - 1.0)) * uWear.z;
            h += (1.0 - abs(wNoise(q * 2.3 + 5.0) * 2.0 - 1.0)) * uWear.z * 0.36;
          }
          if (uWear.w > 0.0) h += wNoise(p * 46.0) * uWear.w;
          return h;
        }`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        wCloud = wNoise(vWorn * 3.1) * 0.6 + wNoise(vWorn * 11.0) * 0.4;
        wDirt = clamp(smoothstep(2.3, 0.5, vWorn.y) * (0.35 + wCloud) * uWear.x, 0.0, 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.118, 0.102, 0.084), wDirt);
        if (uThread > 0.0) {
          float knot = wHash(floor(vWorn * uThread) + 0.5);
          diffuseColor.rgb *= (0.88 + 0.24 * knot) * (0.86 + 0.26 * wCloud);
        }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        /* glsl */ `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (wCloud - 0.45) * uWear.y + wDirt * 0.45, 0.03, 1.0);`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - wDirt;",
      )
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `#include <normal_fragment_maps>
        if (uWear.z + uWear.w > 0.0) {
          vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition);
          float h = wHeight(vWorn);
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
          float det = dot(dx, r1);
          vec3 slope = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
          normal = normalize(abs(det) * normal - slope);
        }`,
      );
  };
  // One program serves them all, only the numbers differ.
  material.customProgramCacheKey = () => "worn";
  return material;
}

type Materials = ReturnType<typeof createMaterials>;
type Finish = keyof Materials;

/** Skins a row of rounded cross-sections. Used for tank, seat and bodies. */
function loft(sections: Section[], power = 2.4, around = 40) {
  const curve = new CatmullRomCurve3(sections.map(([x, y, h]) => new Vector3(x, y, h)));
  const widths = new CatmullRomCurve3(sections.map(([x, , , w]) => new Vector3(x, w, 0)));
  const steps = sections.length * 9;
  const vertices: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const c = curve.getPoint(i / steps);
    const w = widths.getPoint(i / steps).y;
    for (let j = 0; j < around; j++) {
      const a = (j / around) * Math.PI * 2;
      const round = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / power);
      vertices.push(
        c.x,
        c.y + round(Math.sin(a)) * Math.max(c.z, 0.004),
        round(Math.cos(a)) * Math.max(w, 0.004),
      );
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < around; j++) {
      const a = i * around + j;
      const b = i * around + ((j + 1) % around);
      // Winding follows the direction the sections are listed in.
      if (sections[0][0] < sections[sections.length - 1][0])
        index.push(a, a + around, b, b, a + around, b + around);
      else index.push(a, b, a + around, b, b + around, a + around);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const tube = (points: P[], radius: number, segments = 28, round = 14) =>
  new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), segments, radius, round);
const rod = (radius: number, length: number, end = radius, round = 28) =>
  new CylinderGeometry(end, radius, length, round);
const across: P = [Math.PI / 2, 0, 0];
const plate = (
  outline: [number, number][],
  depth: number,
  holes: [number, number, number][] = [],
  bevel = 0.018,
) => {
  const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
  holes.forEach(([x, y, r]) => shape.holes.push(new Path().absarc(x, y, r, 0, Math.PI * 2, true)));
  return new ExtrudeGeometry(shape, {
    depth,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 18,
  });
};

/** Collects parts and welds everything of one material into a single mesh. */
function workshop(materials: Materials) {
  const bins = new Map<Finish, BufferGeometry[]>();
  const holder = new Object3D();
  return {
    add(
      geometry: BufferGeometry,
      finish: Finish,
      at: P = [0, 0, 0],
      turn: P = [0, 0, 0],
      scale: P = [1, 1, 1],
    ) {
      holder.position.set(...at);
      holder.rotation.set(...turn);
      holder.scale.set(...scale);
      holder.updateMatrix();
      let part = geometry.clone().applyMatrix4(holder.matrix);
      geometry.dispose();
      Object.keys(part.attributes).forEach((name) => {
        if (name !== "position" && name !== "normal") part.deleteAttribute(name);
      });
      if (part.index) {
        const flat = part.toNonIndexed();
        part.dispose();
        part = flat;
      }
      bins.set(finish, [...(bins.get(finish) ?? []), part]);
    },
    weld() {
      const group = new Group();
      bins.forEach((parts, finish) => {
        const mesh = new Mesh(mergeGeometries(parts), materials[finish] as Material);
        mesh.castShadow = !["glass", "lamp", "knobSmear", "spokeSmear", "discSmear"].includes(finish);
        mesh.receiveShadow = true;
        mesh.name = finish;
        group.add(mesh);
        parts.forEach((p) => p.dispose());
      });
      return group;
    },
  };
}
type Add = ReturnType<typeof workshop>["add"];

const TAU = Math.PI * 2;

function wheel(add: Add, rear: boolean) {
  const half = rear ? 0.225 : 0.185;
  // Tyre: a real profile with sidewall, shoulder and crown.
  const profile: [number, number][] = [
    [0.655, -half * 0.72],
    [0.7, -half * 0.92],
    [0.79, -half * 1.02],
    [0.875, -half * 0.92],
    [0.93, -half * 0.62],
    [0.952, -half * 0.25],
    [0.952, half * 0.25],
    [0.93, half * 0.62],
    [0.875, half * 0.92],
    [0.79, half * 1.02],
    [0.7, half * 0.92],
    [0.655, half * 0.72],
  ];
  const smooth = new CatmullRomCurve3(profile.map(([r, z]) => new Vector3(r, z, 0))).getPoints(40);
  add(
    new LatheGeometry(
      smooth.map((p) => new Vector2(p.x, p.y)),
      96,
    ),
    "rubber",
    [0, 0, 0],
    across,
  );
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * TAU;
    const at = (r: number, angle: number, z: number): P => [Math.cos(angle) * r, Math.sin(angle) * r, z];
    ([1, -1] as const).forEach((s) => {
      const b = a + (s > 0 ? 0 : TAU / 68);
      add(new BoxGeometry(0.075, 0.125, half * 0.62), "knobs", at(0.957, b, s * half * 0.3), [0, 0, b]);
      add(new BoxGeometry(0.07, 0.1, half * 0.42), "knobs", at(0.918, b + 0.05, s * half * 0.78), [
        s * 0.62,
        0,
        b + 0.05,
      ]);
      add(new BoxGeometry(0.05, 0.085, 0.03), "knobs", at(0.845, b + 0.05, s * half * 0.99), [
        s * 1.2,
        0,
        b + 0.05,
      ]);
    });
  }
  // Cast rim, nine slim spokes, hub
  const rim: [number, number][] = [
    [0.66, -half * 0.78],
    [0.69, -half * 0.8],
    [0.665, -half * 0.66],
    [0.6, -half * 0.42],
    [0.585, 0],
    [0.6, half * 0.42],
    [0.665, half * 0.66],
    [0.69, half * 0.8],
    [0.66, half * 0.78],
    [0.62, half * 0.5],
    [0.565, half * 0.3],
    [0.565, -half * 0.3],
    [0.62, -half * 0.5],
    [0.66, -half * 0.78],
  ];
  add(
    new LatheGeometry(
      rim.map(([r, z]) => new Vector2(r, z)),
      80,
    ),
    "satin",
    [0, 0, 0],
    across,
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    ([1, -1] as const).forEach((s) => {
      const from: P = [Math.cos(a - s * 0.24) * 0.13, Math.sin(a - s * 0.24) * 0.13, s * 0.03];
      const to: P = [Math.cos(a) * 0.59, Math.sin(a) * 0.59, 0];
      const mid: P = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, s * 0.02];
      add(tube([from, mid, to], 0.024, 8, 8), "spokes", [0, 0, 0], [0, 0, 0], [1, 1, 1.7]);
    });
  }
  ([-1, 1] as const).forEach((s) =>
    add(new TorusGeometry(0.675, 0.006, 6, 40, 1.1), "red", [0, 0, s * half * 0.83], [0, 0, s]),
  );
  add(rod(0.15, 0.3), "satin", [0, 0, 0], across);
  add(rod(0.055, 0.62), "steel", [0, 0, 0], across);
  // Drilled brake disc
  const radius = rear ? 0.36 : 0.43;
  const holes: [number, number, number][] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const r = radius - 0.045 - (i % 3) * 0.032;
    holes.push([Math.cos(a) * r, Math.sin(a) * r, 0.0125]);
  }
  holes.push([0, 0, radius - 0.15]);
  const edge = Array.from({ length: 72 }, (_, i): [number, number] => {
    const a = (i / 72) * TAU;
    const r = radius + Math.sin(a * 9) * 0.008;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  const side = rear ? 0.17 : -0.17;
  add(plate(edge, 0.014, holes, 0.003), "drilled", [0, 0, side]);
  // The same parts as the eye sees them at speed
  const band = (points: [number, number][], finish: Finish) =>
    add(
      new LatheGeometry(
        points.map(([r, z]) => new Vector2(r, z)),
        72,
      ),
      finish,
      [0, 0, 0],
      across,
    );
  band(
    [
      [0.86, -half * 1.05],
      [0.95, -half * 0.86],
      [0.99, -half * 0.55],
      [0.99, half * 0.55],
      [0.95, half * 0.86],
      [0.86, half * 1.05],
    ],
    "knobSmear",
  );
  ([-0.045, 0.045] as const).forEach((z) =>
    band(
      [
        [0.13, z * 1.6],
        [0.59, z],
      ],
      "spokeSmear",
    ),
  );
  ([side - 0.004, side + 0.02] as const).forEach((z) =>
    band(
      [
        [radius - 0.15, z],
        [radius, z],
      ],
      "discSmear",
    ),
  );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    add(
      new BoxGeometry(0.2, 0.045, 0.02),
      "satin",
      [Math.cos(a) * (radius - 0.22), Math.sin(a) * (radius - 0.22), side],
      [0, 0, a],
    );
  }
  if (rear) {
    // Sprocket
    const teeth = Array.from({ length: 120 }, (_, i): [number, number] => {
      const a = (i / 120) * TAU;
      const r = 0.29 + (i % 4 < 2 ? 0.02 : 0);
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    add(
      plate(
        teeth,
        0.02,
        [0, 1, 2, 3, 4].map((i): [number, number, number] => [
          Math.cos((i / 5) * TAU) * 0.18,
          Math.sin((i / 5) * TAU) * 0.18,
          0.06,
        ]),
        0.003,
      ),
      "steel",
      [0, 0, -0.27],
    );
  }
}

/** `front` moves with the front axle, `arm` with the rear one, the rest is sprung. */
function chassis(add: Add, front: Add, arm: Add, bars: Add) {
  const both = (build: (side: 1 | -1) => void) => ([1, -1] as const).forEach(build);
  const bolt = (at: P, r = 0.028, turn: P = across, to = add) => to(rod(r, 0.03, r, 6), "steel", at, turn);

  // Fork: black upper legs, bright lower legs, clamps, axle lugs
  both((s) => {
    const z = s * 0.3;
    front(
      tube(
        [
          [2.2, 1.08, z],
          [1.83, 1.92, z],
        ],
        0.066,
        2,
        24,
      ),
      "chrome",
    );
    bars(
      tube(
        [
          [1.9, 1.75, z],
          [1.17, 3.42, z],
        ],
        0.092,
        2,
        24,
      ),
      "satin",
    );
    bars(
      tube(
        [
          [1.9, 1.75, z],
          [1.87, 1.83, z],
        ],
        0.104,
        2,
        24,
      ),
      "satin",
    );
    front(
      plate(
        [
          [-0.1, -0.13],
          [0.1, -0.13],
          [0.13, 0.1],
          [0, 0.24],
          [-0.12, 0.1],
        ],
        0.1,
      ),
      "satin",
      [2.24, 1.0, z - 0.05],
      [0, 0, 0.4],
    );
    bolt([2.28, 1, z + s * 0.09], 0.05, across, front);
    bars(new SphereGeometry(0.05, 12, 8), "steel", [1.16, 3.45, z], [0, 0, 0], [1, 0.5, 1]);
  });
  bars(new BoxGeometry(0.3, 0.09, 0.82), "satin", [1.45, 2.72, 0], [0, 0, 0.41]);
  bars(new BoxGeometry(0.28, 0.07, 0.8), "satin", [1.2, 3.32, 0], [0, 0, 0.41]);
  bars(
    tube(
      [
        [1.28, 3.28, 0],
        [1.44, 2.7, 0],
      ],
      0.1,
      2,
    ),
    "satin",
  );
  // Front mudguard, following the tyre
  front(new TorusGeometry(1.1, 0.02, 6, 40, 1.62), "satin", [2.28, 1, 0], [0, 0, 0.82], [1, 1, 11]);
  both((s) =>
    front(
      tube(
        [
          [2.02, 2.07, s * 0.2],
          [1.86, 1.9, s * 0.29],
        ],
        0.03,
        2,
      ),
      "satin",
    ),
  );
  // Radial caliper
  front(
    plate(
      [
        [-0.1, -0.16],
        [0.08, -0.16],
        [0.12, 0.12],
        [-0.06, 0.18],
      ],
      0.12,
    ),
    "gold",
    [1.93, 1.22, -0.25],
    [0, 0, 0.5],
  );
  bolt([1.9, 1.16, -0.27], 0.022, across, front);
  bolt([1.95, 1.3, -0.27], 0.022, across, front);

  // Round lamp with a T-shaped light
  const eye = [1.68, 2.9] as const;
  bars(rod(0.34, 0.2, 0.36, 48), "satin", [eye[0] - 0.06, eye[1], 0], [0, 0, -Math.PI / 2]);
  bars(
    new SphereGeometry(0.34, 32, 16, 0, TAU, 0, Math.PI / 2),
    "satin",
    [eye[0] - 0.16, eye[1], 0],
    [0, 0, Math.PI / 2],
    [1, 0.62, 1],
  );
  bars(new TorusGeometry(0.345, 0.024, 12, 56), "chrome", [eye[0] + 0.05, eye[1], 0], [0, Math.PI / 2, 0]);
  bars(rod(0.32, 0.02, 0.32, 48), "reflector", [eye[0] + 0.0, eye[1], 0], [0, 0, -Math.PI / 2]);
  bars(new BoxGeometry(0.02, 0.07, 0.42), "lamp", [eye[0] + 0.05, eye[1] + 0.13, 0]);
  bars(new BoxGeometry(0.02, 0.3, 0.07), "lamp", [eye[0] + 0.05, eye[1] - 0.03, 0]);
  both((s) => bars(new BoxGeometry(0.03, 0.2, 0.17), "plastic", [eye[0] + 0.02, eye[1] - 0.09, s * 0.14]));
  bars(
    new SphereGeometry(0.335, 40, 12, 0, TAU, 0, Math.PI / 2),
    "glass",
    [eye[0] + 0.04, eye[1], 0],
    [0, 0, -Math.PI / 2],
    [1, 0.24, 1],
  );
  both((s) => {
    bars(
      tube(
        [
          [1.5, 3.06, s * 0.3],
          [1.53, 3.1, s * 0.5],
        ],
        0.028,
        2,
      ),
      "plastic",
    );
    bars(
      loft(
        [
          [0.2, 0, 0.012, 0.02],
          [0.05, 0, 0.05, 0.05],
          [-0.18, 0, 0.045, 0.045],
          [-0.24, 0, 0.01, 0.01],
        ],
        2,
        16,
      ),
      "plastic",
      [1.53, 3.1, s * 0.66],
      [0, (-s * Math.PI) / 2, 0],
    );
    bars(new BoxGeometry(0.035, 0.045, 0.26), "amber", [1.575, 3.1, s * 0.66]);
  });

  // Bars, grips, levers, switches, mirrors, single round clock
  bars(
    tube(
      [
        [0.55, 3.57, -1.24],
        [0.66, 3.6, -0.86],
        [0.98, 3.62, -0.46],
        [1.12, 3.46, -0.16],
        [1.12, 3.46, 0.16],
        [0.98, 3.62, 0.46],
        [0.66, 3.6, 0.86],
        [0.55, 3.57, 1.24],
      ],
      0.036,
      70,
    ),
    "satin",
  );
  both((s) => {
    bars(
      tube(
        [
          [0.54, 3.565, s * 1.3],
          [0.64, 3.595, s * 0.92],
        ],
        0.056,
        4,
      ),
      "rubber",
    );
    bars(rod(0.066, 0.05), "steel", [0.533, 3.56, s * 1.33], [Math.PI / 2, 0, 0.25 * s]);
    bars(new BoxGeometry(0.15, 0.13, 0.13), "plastic", [0.7, 3.61, s * 0.82], [0, s * 0.25, 0]);
    bars(
      tube(
        [
          [0.8, 3.6, s * 0.84],
          [0.86, 3.56, s * 1.02],
          [0.76, 3.54, s * 1.3],
        ],
        0.02,
        14,
        8,
      ),
      "steel",
    );
    bars(
      tube(
        [
          [0.74, 3.64, s * 0.78],
          [0.78, 3.86, s * 0.86],
          [0.72, 4.02, s * 0.98],
        ],
        0.018,
        14,
        8,
      ),
      "satin",
    );
    bars(
      rod(0.145, 0.045, 0.13, 40),
      "satin",
      [0.72, 4.08, s * 1.04],
      [0, 0, Math.PI / 2 - 0.1],
      [1, 1, 1.12],
    );
    bars(
      rod(0.125, 0.01, 0.125, 40),
      "chrome",
      [0.692, 4.08, s * 1.04],
      [0, 0, Math.PI / 2 - 0.1],
      [1, 1, 1.12],
    );
    // Cables fall in front of the bars and disappear behind the lamp
    bars(
      tube(
        [
          [0.8, 3.6, s * 0.76],
          [1.32, 3.74, s * 0.5],
          [1.5, 3.3, s * 0.2],
          [1.3, 2.8, s * 0.12],
        ],
        0.014,
        30,
        6,
      ),
      "rubber",
    );
  });
  bars(
    tube(
      [
        [0.74, 3.58, -0.78],
        [1.42, 3.66, -0.42],
        [1.62, 2.7, -0.34],
        [2.02, 1.7, -0.36],
        [1.93, 1.34, -0.28],
      ],
      0.014,
      40,
      6,
    ),
    "rubber",
  );
  bars(new BoxGeometry(0.14, 0.1, 0.16), "plastic", [0.76, 3.7, -0.66]);
  bars(rod(0.165, 0.13, 0.15, 40), "satin", [1.2, 3.74, 0.16], [0, 0, 0.95]);
  bars(rod(0.148, 0.01, 0.148, 40), "visor", [1.147, 3.782, 0.16], [0, 0, 0.95]);
  bars(
    new TorusGeometry(0.152, 0.014, 8, 40),
    "chrome",
    [1.147, 3.782, 0.16],
    [0, Math.PI / 2, 0.95 - Math.PI / 2 + Math.PI / 2],
  );

  // Tank: highest in the front third, tucked in at the knees
  const tank: Section[] = [
    [1.14, 2.74, 0.04, 0.1],
    [1.1, 2.76, 0.24, 0.3],
    [0.92, 2.81, 0.39, 0.46],
    [0.6, 2.83, 0.44, 0.56],
    [0.25, 2.81, 0.43, 0.57],
    [-0.1, 2.74, 0.38, 0.5],
    [-0.42, 2.65, 0.28, 0.39],
    [-0.68, 2.55, 0.17, 0.29],
    [-0.78, 2.5, 0.06, 0.18],
  ];
  add(loft(tank, 2.7, 72), "paint");
  // A darker band over the back of the tank
  add(
    loft(
      tank.map(([x, y, h, w]): Section => [x, y, h + 0.004, w * 0.3]),
      5,
      40,
    ),
    "stripe",
  );
  add(rod(0.13, 0.03, 0.12, 40), "satin", [0.42, 3.275, 0], [0, 0, 0.02]);
  add(rod(0.085, 0.03, 0.08, 40), "chrome", [0.42, 3.293, 0], [0, 0, 0.02]);
  add(
    tube(
      [
        [1.05, 2.42, 0.32],
        [0.4, 2.38, 0.52],
        [-0.3, 2.37, 0.42],
        [-0.72, 2.4, 0.24],
      ],
      0.02,
      30,
      8,
    ),
    "satin",
  );
  add(
    tube(
      [
        [1.05, 2.42, -0.32],
        [0.4, 2.38, -0.52],
        [-0.3, 2.37, -0.42],
        [-0.72, 2.4, -0.24],
      ],
      0.02,
      30,
      8,
    ),
    "satin",
  );

  // One-piece ribbed seat
  add(
    loft(
      [
        [-0.58, 2.52, 0.04, 0.16],
        [-0.72, 2.53, 0.15, 0.27],
        [-1.05, 2.54, 0.17, 0.38],
        [-1.5, 2.6, 0.18, 0.43],
        [-1.95, 2.72, 0.18, 0.42],
        [-2.4, 2.83, 0.16, 0.37],
        [-2.72, 2.88, 0.11, 0.29],
        [-2.8, 2.88, 0.02, 0.18],
      ],
      2.9,
      56,
    ),
    "leather",
  );
  for (let i = 0; i < 11; i++) {
    const x = -1.62 - i * 0.1;
    add(
      tube(
        [
          [x, 2.79 + i * 0.1 * 0.235, -0.27],
          [x, 2.815 + i * 0.1 * 0.235, 0],
          [x, 2.79 + i * 0.1 * 0.235, 0.27],
        ],
        0.02,
        10,
        6,
      ),
      "leather",
    );
  }
  // Tail: loop, light, bracket, plate, indicators
  add(
    loft(
      [
        [-2.5, 2.66, 0.05, 0.28],
        [-2.75, 2.7, 0.07, 0.26],
        [-2.84, 2.72, 0.05, 0.2],
      ],
      4,
      24,
    ),
    "satin",
  );
  add(
    loft(
      [
        [-2.7, 2.72, 0.035, 0.24],
        [-2.83, 2.735, 0.045, 0.22],
        [-2.87, 2.74, 0.03, 0.17],
      ],
      4,
      24,
    ),
    "tail",
  );
  both((s) => {
    add(
      tube(
        [
          [-0.5, 2.32, s * 0.27],
          [-1.3, 2.3, s * 0.32],
          [-2.1, 2.5, s * 0.3],
          [-2.75, 2.66, s * 0.2],
        ],
        0.05,
        40,
      ),
      "satin",
    );
    add(
      tube(
        [
          [-1.35, 2.22, s * 0.28],
          [-2.1, 2.36, s * 0.24],
          [-2.8, 2.5, s * 0.14],
          [-3.42, 2.42, s * 0.07],
        ],
        0.055,
        40,
      ),
      "satin",
    );
    add(
      tube(
        [
          [-3.2, 2.44, s * 0.06],
          [-3.24, 2.44, s * 0.3],
        ],
        0.022,
        2,
      ),
      "plastic",
    );
    add(new SphereGeometry(0.07, 20, 14), "amber", [-3.26, 2.44, s * 0.36], [0, 0, 0], [0.8, 0.7, 1.4]);
  });
  add(
    plate(
      [
        [0, 0],
        [0.09, 0],
        [0.02, -0.66],
        [-0.05, -0.66],
      ],
      0.24,
    ),
    "plastic",
    [-3.42, 2.44, -0.12],
    [0, 0, -0.35],
  );
  add(new BoxGeometry(0.02, 0.24, 0.42), "plate", [-3.665, 2.04, 0], [0, 0, -0.35]);
  // Rear hugger
  add(new TorusGeometry(1.12, 0.018, 6, 40, 1.15), "satin", [-2.28, 1, 0], [0, 0, 1.02], [1, 1, 13]);

  // Side panels and the silver intake
  both((s) => {
    const z = s > 0 ? 0.33 : -0.4;
    add(
      plate(
        [
          [-0.14, 2.3],
          [-1.28, 2.32],
          [-1.42, 2.2],
          [-1.02, 1.74],
          [-0.3, 1.76],
        ],
        0.07,
        [],
        0.03,
      ),
      "satin",
      [0, 0, z],
    );
    add(
      plate(
        [
          [-0.42, 2.2],
          [-1.16, 2.22],
          [-0.96, 1.92],
          [-0.48, 1.9],
        ],
        0.03,
        [],
        0.02,
      ),
      "plastic",
      [0, 0, s > 0 ? z + 0.07 : z - 0.03],
    );
    add(
      plate(
        [
          [-0.02, 2.22],
          [-0.24, 2.24],
          [-0.28, 2.0],
          [-0.06, 1.98],
        ],
        0.05,
        [],
        0.02,
      ),
      "steel",
      [0, 0, z + s * 0.045],
    );
    bolt([-1.22, 2.24, s * 0.445]);
    bolt([-1.02, 1.82, s * 0.445]);
  });

  // Frame
  both((s) => {
    add(
      tube(
        [
          [1.3, 2.95, s * 0.06],
          [1.02, 2.1, s * 0.2],
          [0.94, 1.2, s * 0.26],
          [0.5, 0.86, s * 0.27],
          [-0.5, 0.92, s * 0.27],
          [-0.72, 1.4, s * 0.28],
          [-0.62, 2.2, s * 0.26],
        ],
        0.05,
        70,
      ),
      "satin",
    );
    // Twin rear shocks with springs
    const from = new Vector3(-1.62, 1.18, s * 0.3);
    const to = new Vector3(-1.3, 2.26, s * 0.33);
    const coil = Array.from({ length: 150 }, (_, i): P => {
      const t = i / 149;
      const c = from.clone().lerp(to, 0.14 + t * 0.6);
      return [
        c.x + Math.cos(t * 62) * 0.085,
        c.y + Math.cos(t * 62) * -0.026,
        c.z + Math.sin(t * 62) * 0.085,
      ];
    });
    add(tube(coil, 0.016, 420, 6), "satin");
    add(tube([from.toArray() as P, to.toArray() as P], 0.045, 2), "steel");
    add(tube([from.clone().lerp(to, 0.68).toArray() as P, to.toArray() as P], 0.078, 2), "satin");
    // Box swingarm
    arm(
      plate(
        [
          [-0.55, 1.3],
          [-0.55, 1.12],
          [-2.3, 0.9],
          [-2.44, 1.0],
          [-2.3, 1.12],
          [-1.4, 1.27],
        ],
        0.09,
      ),
      "satin",
      [0, 0, s * 0.33 - 0.045],
    );
    bolt([-2.28, 1.0, s * 0.4], 0.06, across, arm);
    // Rider and passenger pegs
    add(
      tube(
        [
          [-0.6, 1.24, s * 0.34],
          [-0.52, 1.16, s * 0.5],
        ],
        0.04,
        2,
      ),
      "satin",
    );
    add(rod(0.045, 0.3, 0.05), "rubber", [-0.42, 1.13, s * 0.64], across);
    add(
      tube(
        [
          [-1.18, 1.72, s * 0.34],
          [-1.4, 1.42, s * 0.4],
        ],
        0.03,
        2,
      ),
      "satin",
    );
    add(rod(0.032, 0.18), "rubber", [-1.42, 1.42, s * 0.48], across);
  });

  // Engine: upright cooled single, round covers, belly pan
  const lean = 0.16;
  for (let i = 0; i < 11; i++) {
    const w = i > 7 ? 0.5 : 0.62;
    add(
      plate(
        [
          [-w / 2, -0.27],
          [w / 2, -0.27],
          [w / 2, 0.27],
          [-w / 2, 0.27],
        ],
        0.018,
        [],
        0.008,
      ),
      i % 2 ? "fins" : "engine",
      [0.42 - i * 0.009, 1.66 + i * 0.062, 0],
      [-Math.PI / 2, lean, 0],
    );
  }
  add(new BoxGeometry(0.42, 0.72, 0.4), "engine", [0.4, 1.98, 0], [0, 0, lean]);
  add(
    loft(
      [
        [0.66, 2.38, 0.05, 0.2],
        [0.52, 2.4, 0.11, 0.27],
        [0.16, 2.36, 0.11, 0.27],
        [0.04, 2.33, 0.04, 0.2],
      ],
      4,
      32,
    ),
    "engine",
  );
  add(
    loft(
      [
        [0.86, 1.3, 0.08, 0.2],
        [0.7, 1.32, 0.3, 0.3],
        [0.2, 1.34, 0.4, 0.33],
        [-0.4, 1.36, 0.36, 0.32],
        [-0.78, 1.38, 0.2, 0.26],
      ],
      3,
      40,
    ),
    "engine",
  );
  both((s) => {
    add(rod(0.37, 0.12, 0.34, 56), "engine", [0.28, 1.32, s * 0.38], s > 0 ? across : [-Math.PI / 2, 0, 0]);
    add(rod(0.27, 0.1, 0.25, 48), "engine", [-0.3, 1.36, s * 0.36], s > 0 ? across : [-Math.PI / 2, 0, 0]);
    add(new TorusGeometry(0.3, 0.012, 8, 56), "steel", [0.28, 1.32, s * 0.445]);
    add(rod(0.1, 0.03, 0.09, 32), "steel", [0.28, 1.32, s * 0.45], across);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.2;
      bolt([0.28 + Math.cos(a) * 0.335, 1.32 + Math.sin(a) * 0.335, s * 0.44], 0.02);
    }
    for (let i = 0; i < 5; i++)
      add(new BoxGeometry(0.2, 0.026, 0.02), "plastic", [0.84, 0.98 + i * 0.062, s * 0.345], [0, 0, 0.35]);
    add(
      plate(
        [
          [1.06, 1.34],
          [0.98, 0.98],
          [0.55, 0.68],
          [-0.32, 0.66],
          [-0.3, 0.86],
          [0.3, 0.92],
          [0.76, 1.2],
        ],
        0.035,
        [],
        0.02,
      ),
      "plastic",
      [0, 0, s * 0.3 - 0.017],
    );
  });
  add(
    loft(
      [
        [1.06, 1.16, 0.16, 0.24],
        [0.78, 0.86, 0.12, 0.3],
        [0.3, 0.73, 0.07, 0.3],
        [-0.3, 0.72, 0.05, 0.28],
      ],
      4,
      32,
    ),
    "plastic",
  );
  add(new BoxGeometry(0.1, 0.42, 0.5), "engine", [1.02, 2.02, 0], [0, 0, 0.12]);
  for (let i = 0; i < 9; i++)
    add(new BoxGeometry(0.11, 0.012, 0.48), "fins", [1.025 - i * 0.005, 1.85 + i * 0.042, 0], [0, 0, 0.12]);

  // Exhaust on the right: bright header, dark silencer with a heat shield
  add(
    tube(
      [
        [0.66, 2.08, 0.08],
        [0.92, 1.96, 0.18],
        [1.0, 1.55, 0.3],
        [0.8, 0.96, 0.36],
        [0.3, 0.8, 0.4],
        [-0.5, 0.84, 0.44],
        [-0.98, 0.9, 0.52],
      ],
      0.066,
      80,
      20,
    ),
    "steel",
  );
  add(
    loft(
      [
        [-0.82, 0.9, 0.07, 0.07],
        [-0.98, 0.92, 0.17, 0.15],
        [-1.3, 0.98, 0.25, 0.2],
        [-1.9, 1.1, 0.27, 0.215],
        [-2.45, 1.2, 0.26, 0.21],
        [-2.66, 1.24, 0.22, 0.18],
        [-2.72, 1.25, 0.12, 0.1],
      ],
      2.3,
      48,
    ),
    "engine",
    [0, 0, 0.6],
  );
  add(
    plate(
      [
        [-1.12, 1.06],
        [-1.4, 0.98],
        [-2.3, 1.13],
        [-2.4, 1.26],
        [-2.2, 1.31],
        [-1.3, 1.14],
      ],
      0.02,
      [],
      0.02,
    ),
    "satin",
    [0, 0, 0.8],
  );
  for (let i = 0; i < 4; i++)
    add(
      new BoxGeometry(0.12, 0.03, 0.02),
      "plastic",
      [-1.6 - i * 0.16, 1.13 + i * 0.028, 0.835],
      [0, 0, 0.6],
    );
  add(rod(0.085, 0.05, 0.085, 32), "steel", [-2.73, 1.25, 0.6], [0, 0, Math.PI / 2 - 0.18]);
  add(rod(0.066, 0.06, 0.066, 32), "plastic", [-2.75, 1.253, 0.6], [0, 0, Math.PI / 2 - 0.18]);

  // Chain on the left, link by link
  const links = 46;
  for (let i = 0; i < links; i++) {
    (
      [
        [1.27, 1.31],
        [1.13, 0.71],
      ] as const
    ).forEach(([front, back]) => {
      const t = (i + 0.5) / links;
      add(new BoxGeometry(0.03, 0.038, i % 2 ? 0.05 : 0.03), "steel", [
        -0.42 - t * 1.86,
        front + (back - front) * t,
        -0.265,
      ]);
    });
  }
  add(
    plate(
      [
        [-0.5, 1.42],
        [-0.5, 1.36],
        [-2.2, 1.36],
        [-2.4, 1.24],
        [-2.36, 1.42],
      ],
      0.05,
      [],
      0.012,
    ),
    "plastic",
    [0, 0, -0.31],
  );
  // Gear lever and brake pedal
  add(
    tube(
      [
        [-0.55, 1.18, -0.42],
        [-0.2, 1.1, -0.5],
        [0.02, 1.12, -0.52],
      ],
      0.022,
      14,
      8,
    ),
    "steel",
  );
  add(rod(0.03, 0.12), "rubber", [0.02, 1.12, -0.58], across);
  add(
    tube(
      [
        [-0.55, 1.12, 0.44],
        [-0.2, 1.04, 0.56],
        [0.02, 1.08, 0.58],
      ],
      0.022,
      14,
      8,
    ),
    "steel",
  );
}

/** The point the head turns around. */
const NECK: P = [-0.56, 4.75, 0];

function backpack(add: Add) {
  const pack: Section[] = [
    [-0.02, 0, 0.1, 0.2],
    [0.06, 0, 0.2, 0.33],
    [0.45, 0, 0.27, 0.37],
    [0.95, 0, 0.24, 0.35],
    [1.24, 0, 0.15, 0.27],
    [1.32, 0, 0.04, 0.14],
  ];
  const tilt = 1.2;
  add(loft(pack, 3.2, 48), "canvas", [-1.62, 3.32, 0], [0, 0, tilt]);
  add(
    loft(
      [
        [0.1, 0, 0.03, 0.16],
        [0.16, 0, 0.1, 0.25],
        [0.5, 0, 0.11, 0.26],
        [0.6, 0, 0.03, 0.18],
      ],
      3.4,
      32,
    ),
    "canvas",
    [-1.86, 3.42, 0],
    [0, 0, tilt],
  );
  add(
    loft(
      [
        [0.98, 0, 0.02, 0.24],
        [1.02, 0, 0.18, 0.36],
        [1.3, 0, 0.12, 0.28],
        [1.38, 0, 0.02, 0.12],
      ],
      3,
      32,
    ),
    "strap",
    [-1.66, 3.33, 0],
    [0, 0, tilt],
  );
  ([1, -1] as const).forEach((s) => {
    add(
      tube(
        [
          [-1.439, 4.046, s * 0.3],
          [-1.384, 4.163, s * 0.3],
          [-1.317, 4.288, s * 0.31],
          [-1.231, 4.416, s * 0.33],
          [-1.101, 4.564, s * 0.35],
          [-0.866, 4.809, s * 0.36],
          [-0.7, 4.607, s * 0.36],
          [-0.647, 4.339, s * 0.36],
          [-0.631, 4.15, s * 0.36],
          [-0.681, 3.992, s * 0.37],
          [-0.774, 3.885, s * 0.39],
          [-0.849, 3.817, s * 0.42],
          [-0.95, 3.806, s * 0.46],
        ],
        0.03,
        60,
        8,
      ),
      "strap",
      [0, 0, 0],
      [0, 0, 0],
      [1, 1, 1],
    );
  });
}

type Bend = "tuck" | "lean" | "left" | "right" | "down";
type Cloth = "hands" | "neck" | "trousers" | "shoes" | "hoodie";

/**
 * The traveller, already holding the bars: "boy sherry arian" by sherry_arian,
 * CC BY 4.0, posed and packed by scripts/models.mjs.
 */
async function createTraveller(renderer: WebGLRenderer) {
  const { parts, range } = await loadParts<Cloth>("/ride/rider.bin.gz");
  const picture = async (name: string, colour: boolean) => {
    const { texture } = await loadPicture(renderer, `/ride/${name}-${colour ? "color" : "normal"}.webp`, {
      prepare: (t) => {
        t.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
        t.anisotropy = 4;
      },
    });
    return texture;
  };
  const dressed = async (name: string, roughness: number, wear: Wear, tint = 0xffffff) => {
    const [map, normalMap] = await Promise.all([picture(name, true), picture(name, false)]);
    const normalScale = new Vector2(1.3, 1.3);
    return worn(
      new MeshStandardMaterial({ color: tint, map, normalMap, normalScale, roughness, side: DoubleSide }),
      { ...wear, unit: range },
    );
  };
  const wind = { value: new Vector2() };
  const [hoodie, trousers, shoes] = await Promise.all([
    dressed(
      "hoodie",
      0.94,
      { dust: 0.1, smudge: 0.08, folds: 0.012, grain: 0.0012, thread: 80, wind },
      0xd8d2c6,
    ),
    dressed("trousers", 0.86, { dust: 0.35, folds: 0.014, grain: 0.001, thread: 90 }, 0xffffff),
    dressed("shoes", 0.7, { dust: 0.45, smudge: 0.2 }, 0xffffff),
  ]);
  const materials: Record<Cloth, MeshStandardMaterial> = {
    hoodie,
    trousers,
    shoes,
    // Riding gloves
    hands: worn(physical(0x1d1610, 0.5), { smudge: 0.25, folds: 0.01, grain: 0.0016, unit: range }),
    neck: physical(0x9a6a4e, 0.6),
  };
  const traveller = new Group();
  const meshes: Mesh[] = [];
  parts.forEach((geometry, name) => {
    const mesh = new Mesh(geometry, materials[name]);
    meshes.push(mesh);
    mesh.scale.setScalar(range);
    mesh.castShadow = mesh.receiveShadow = true;
    traveller.add(mesh);
  });
  return {
    traveller,
    wind: wind.value,
    /** How much of each pose from scripts/models.mjs, 0..1. */
    bend(poses: Record<Bend, number>) {
      for (const { morphTargetDictionary: names, morphTargetInfluences: shares } of meshes)
        if (names && shares) for (const pose in names) shares[names[pose]] = poses[pose as Bend];
    },
    dispose() {
      parts.forEach((geometry) => geometry.dispose());
      Object.values(materials).forEach((material) => {
        material.map?.dispose();
        material.normalMap?.dispose();
        material.dispose();
      });
    },
  };
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Where the rear arm swings, and how far the axles are from it. */
const PIVOT: P = [-0.55, 1.21, 0];

/** Where the rider's back bends, and how far each pose moves the neck. */
const WAIST: P = [-1.284, 3.405, 0];
const NODS = { tuck: [0.21, -0.113, 0], lean: [0.031, -0.029, 0.184], steer: [-0.007, 0.001, -0.065] };
/** Angles of the poses in scripts/models.mjs. */
const FULL = { tuck: 0.2, lean: 0.16, steer: 0.28 };

export type Stance = {
  /** Rotation of the wheels in radians. A braked wheel stands still. */
  rear: number;
  front: number;
  /** How far the springs are pressed, and how far the nose dips. */
  sink: number;
  dive: number;
  /** Height of each wheel on the unevenness of the road. */
  hops: [rear: number, front: number];
  /** 0 = every spoke is visible, 1 = the wheel is a blur. */
  blur: number;
  /** Direction of the rider's eyes, sideways and down. */
  look: number;
  nod: number;
  /** 0..1 */
  brake: number;
  /** Angle of the forks, positive to the left. */
  steer: number;
  /** The rider's back, forward and to the right, in radians. */
  tuck: number;
  lean: number;
  /** 1 = the right foot is on the road. */
  foot: number;
  /** Wind in the clothes 0..1, and the time. */
  wind: number;
  time: number;
};

/** The bike at rest. */
export const STILL: Stance = {
  rear: 0,
  front: 0,
  sink: 0,
  dive: 0,
  hops: [0, 0],
  blur: 0,
  look: 0,
  nod: 0,
  brake: 0,
  steer: 0,
  tuck: 0,
  lean: 0,
  foot: 0,
  wind: 0,
  time: 0,
};

export async function createBike(renderer: WebGLRenderer) {
  const materials = createMaterials();
  const [person, hat] = await Promise.all([
    createTraveller(renderer),
    createHelmet((shell) => worn(shell, { smudge: 0.12, dust: 0 })),
  ]);
  const bike = new Group();
  /** Everything the springs carry. It pitches around the middle of the bike. */
  const sprung = new Group();
  sprung.position.y = 1.4;
  const carried = new Group();
  carried.position.y = -1.4;
  sprung.add(carried);
  carried.add(person.traveller);
  bike.add(sprung);
  const wheels: Group[] = [];
  for (const x of [-2.28, 2.28]) {
    await pause();
    const shop = workshop(materials);
    wheel(shop.add, x < 0);
    const group = shop.weld();
    group.position.set(x, 1, 0);
    wheels.push(group);
    bike.add(group);
  }
  await pause();
  const frame = workshop(materials);
  const fork = workshop(materials);
  const swing = workshop(materials);
  const upper = workshop(materials);
  chassis(frame.add, fork.add, swing.add, upper.add);
  carried.add(frame.weld());
  // Bars, lamp and upper fork turn around the steering axis with the wheel.
  const bars = upper.weld();
  carried.add(bars);
  const legs = fork.weld();
  bike.add(legs);
  const axis = new Vector3(-0.49, 1, 0).normalize();
  const steering = new Quaternion();
  const hub = new Vector3(2.2, 1.08, 0);
  const swung = new Vector3();
  const arm = new Group();
  arm.position.set(...PIVOT);
  const steel = swing.weld();
  steel.position.set(-PIVOT[0], -PIVOT[1], 0);
  arm.add(steel);
  carried.add(arm);
  await pause();
  const luggage = workshop(materials);
  backpack(luggage.add);
  const pack = new Group();
  pack.position.set(...WAIST);
  pack.rotation.order = "XYZ";
  const load = luggage.weld();
  load.position.set(-WAIST[0], -WAIST[1], 0);
  pack.add(load);
  carried.add(pack);
  const head = new Group();
  hat.helmet.scale.setScalar(0.9);
  hat.helmet.position.set(0.1, 0.34, 0);
  head.add(hat.helmet);
  head.position.set(...NECK);
  carried.add(head);

  const smears = wheels.flatMap((w) => w.children.filter((c) => c.name.endsWith("Smear")));

  return {
    bike,
    pose({ rear, front, sink, dive, hops, steer, tuck, lean, foot, look, nod, blur, brake, ...air }: Stance) {
      wheels[0].rotation.z = -rear;
      wheels[0].position.y = 1 + hops[0];
      steering.setFromAxisAngle(axis, steer);
      bars.quaternion.copy(steering);
      bars.position.copy(hub).sub(swung.copy(hub).applyQuaternion(steering));
      // The lower fork slides along the upper one.
      legs.quaternion.copy(steering);
      legs.position.copy(bars.position).addScaledVector(axis, hops[1]);
      wheels[1].rotation.set(0, 0, -front);
      wheels[1].quaternion.premultiply(steering);
      wheels[1].position.set(2.28, 1, 0).applyQuaternion(steering).add(legs.position);
      sprung.position.y = 1.4 - sink;
      sprung.rotation.z = -dive;
      // The arm stays on the axle while the frame moves above it.
      arm.rotation.z = (2.28 * dive - sink - hops[0]) / 1.73;
      const turned = steer / FULL.steer;
      person.bend({
        tuck: tuck / FULL.tuck,
        lean: lean / FULL.lean,
        left: Math.max(0, turned),
        right: Math.max(0, -turned),
        down: foot,
      });
      pack.rotation.set(lean, steer * 0.8, -tuck);
      head.position.fromArray(
        NECK.map(
          (v, i) =>
            v +
            (NODS.tuck[i] * tuck) / FULL.tuck +
            (NODS.lean[i] * lean) / FULL.lean +
            NODS.steer[i] * turned,
        ),
      );
      head.rotation.set(0, look, nod);
      person.wind.set(air.wind, air.time * 34);
      smears.forEach((s) => (s.visible = blur > 0.01));
      const solid = 1 - blur;
      materials.knobs.opacity = 0.12 + solid * 0.88;
      materials.spokes.opacity = 0.1 + solid * 0.9;
      materials.drilled.opacity = 0.35 + solid * 0.65;
      materials.knobSmear.opacity = blur * 0.8;
      materials.spokeSmear.opacity = blur * 0.32;
      materials.discSmear.opacity = blur * 0.5;
      materials.tail.emissiveIntensity = 1.1 + brake * 5;
    },
    dispose() {
      bike.traverse((o) => o instanceof Mesh && o.geometry.dispose());
      Object.values(materials).forEach((material) => material.dispose());
    },
  };
}
