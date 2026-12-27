/**
 * Packs traveller and helmet for the web: `node scripts/models.mjs`.
 *
 * "boy sherry arian" by sherry_arian and "T1 HELMET" by Netovanniy, both CC BY
 * 4.0, see the license.txt beside each. The licences ask for the credits on the
 * page /credits. Brand logos of others are left out: the stickers on the
 * helmet, and the emblem on the hoodie.
 *
 * The traveller has bones. Here they take hold of the bike once, and the result
 * is saved as a solid shape. Coordinates are those of src/scene/ride/bike.ts:
 * x forward, y up, z to the right.
 */
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { Matrix4, Object3D, Quaternion, Vector3 } from "three";
import { MeshoptSimplifier } from "three/examples/jsm/libs/meshopt_simplifier.module.js";
import { pack, reader } from "./pack.mjs";

const TO = "public/ride/";
const open = async (from) => {
  const gltf = JSON.parse(await readFile(from + "scene.gltf", "utf8"));
  const read = reader(gltf, await readFile(from + "scene.bin"));
  const nodes = gltf.nodes.map((n) => {
    const o = new Object3D();
    o.name = n.name ?? "";
    if (n.matrix) new Matrix4().fromArray(n.matrix).decompose(o.position, o.quaternion, o.scale);
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  gltf.nodes.forEach((n, i) => n.children?.forEach((c) => nodes[i].add(nodes[c])));
  const root = new Object3D();
  gltf.scenes[0].nodes.forEach((i) => root.add(nodes[i]));
  root.updateMatrixWorld(true);
  return { gltf, read, nodes, root };
};
const blank = () => ({ p: [], n: [], t: [], i: [] });

// ---------------------------------------------------------------- Traveller

const BOY = "src/assets/boy charachter/boy_sherry_arian/";
{
  const { gltf, read, nodes, root } = await open(BOY);
  const bone = (name) => {
    const found = nodes.find((n) => n.name.replace(/_\d+$/, "") === name);
    if (!found) throw new Error(`No bone called ${name}`);
    return found;
  };
  const at = (o) => new Vector3().setFromMatrixPosition(o.matrixWorld);
  const refresh = () => root.updateMatrixWorld(true);
  /** Turns a bone in the space of the bike. */
  const turn = (b, q) => {
    const parent = b.parent.getWorldQuaternion(new Quaternion());
    const world = b.getWorldQuaternion(new Quaternion()).premultiply(q);
    b.quaternion.copy(parent.invert().multiply(world));
    refresh();
  };
  const spin = (b, axis, angle) =>
    turn(b, new Quaternion().setFromAxisAngle(axis.clone().normalize(), angle));
  const point = (b, from, to) =>
    turn(b, new Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize()));
  const SIDE = new Vector3(0, 0, 1);

  const rest = nodes.map((n) => n.quaternion.clone());
  /** The forks turn around this line, see createBike. */
  const HUB = new Vector3(2.2, 1.08, 0);
  const AXIS = new Vector3(-0.49, 1, 0).normalize();

  /** Upper and lower part of a limb reach for a point; the joint leans towards `pole`. */
  const reach = (upper, lower, end, target, pole) => {
    const a = at(upper);
    const l1 = a.distanceTo(at(lower));
    const l2 = at(lower).distanceTo(at(end));
    const way = target.clone().sub(a);
    const d = Math.min(way.length(), (l1 + l2) * 0.998);
    console.log(upper.name, "stretched", (way.length() / (l1 + l2)).toFixed(2));
    way.normalize();
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const out = pole.clone().addScaledVector(way, -pole.dot(way)).normalize();
    const joint = a
      .clone()
      .addScaledVector(way, along)
      .addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
    point(upper, at(lower).sub(a), joint.clone().sub(a));
    point(lower, at(end).sub(at(lower)), a.clone().addScaledVector(way, d).sub(at(lower)));
  };

  /**
   * Seated: 1.87 m become 5.5 units, looking along the road. `tuck` bends the
   * back forward, `lean` to the right, `steer` turns the bars to the left, and
   * `down` puts the right foot on the road.
   */
  const sit = ({ tuck = 0, lean = 0, steer = 0, down = false } = {}) => {
    nodes.forEach((n, i) => n.quaternion.copy(rest[i]));
    root.scale.setScalar(2.95);
    root.rotation.y = Math.PI / 2;
    root.position.set(0, 0, 0);
    refresh();
    root.position.add(new Vector3(-1.34, 3.12, 0).sub(at(bone("Hips"))));
    refresh();
    spin(bone("Hips"), SIDE, -0.16);
    spin(bone("Spine"), SIDE, -0.2 - tuck);
    spin(bone("Spine"), new Vector3(1, 0, 0), lean);
    // The shoulders follow the bars, the head does not.
    spin(bone("Spine"), new Vector3(0, 1, 0), steer * 0.8);
    spin(bone("Neck"), new Vector3(0, 1, 0), steer * -0.8);
    spin(bone("Spine1"), SIDE, -0.16);
    spin(bone("Spine2"), SIDE, -0.1);
    spin(bone("Neck"), SIDE, 0.12 + tuck * 0.5);
    spin(bone("Head"), SIDE, 0.36 + tuck * 0.5);
    const bars = new Quaternion().setFromAxisAngle(AXIS, steer);
    const grip = (v) => v.sub(HUB).applyQuaternion(bars).add(HUB);
    const held = (v) => v.applyQuaternion(bars);
    for (const [name, s] of [
      ["Left", -1],
      ["Right", 1],
    ]) {
      const b = (part) => bone(name + part);
      // Shoulders come forward a little.
      spin(b("Shoulder"), new Vector3(0, 1, 0), s * 0.16);
      const wrist = grip(new Vector3(0.33, 3.705, s * 1.1));
      reach(b("Arm"), b("ForeArm"), b("Hand"), wrist, new Vector3(-0.35, -0.75, s * 0.75));
      // The back of the hand looks up, the knuckles forward.
      const hand = b("Hand");
      point(hand, at(b("HandMiddle1")).sub(at(hand)), held(new Vector3(0.95, -0.2, -s * 0.05)));
      const forward = at(b("HandMiddle1")).sub(at(hand)).normalize();
      const row = at(b("HandIndex1")).sub(at(b("HandPinky1")));
      row.addScaledVector(forward, -row.dot(forward)).normalize();
      const wish = held(new Vector3(-0.15, 0.02, -s));
      wish.addScaledVector(forward, -wish.dot(forward)).normalize();
      const angle = Math.atan2(new Vector3().crossVectors(row, wish).dot(forward), row.dot(wish));
      spin(hand, forward, angle);
      // Fingers close around the grip.
      for (const finger of ["Index", "Middle", "Ring", "Pinky"])
        [0.75, 1.15, 0.8].forEach((bend, i) => spin(b(`Hand${finger}${i + 1}`), held(SIDE.clone()), -bend));
      [
        [0.55, 0.25],
        [0.5, 0.1],
        [0.3, 0],
      ].forEach(([curl, in_], i) => {
        spin(b(`HandThumb${i + 1}`), held(SIDE.clone()), -curl);
        spin(b(`HandThumb${i + 1}`), new Vector3(0, 1, 0), -s * in_);
      });

      const standing = down && s > 0;
      const ankle = standing ? new Vector3(-0.98, 0.56, 0.9) : new Vector3(-0.78, 1.5, s * 0.63);
      reach(b("UpLeg"), b("Leg"), b("Foot"), ankle, new Vector3(1, 0.7, standing ? 0.5 : s * 0.28));
      const foot = b("Foot");
      const toe = at(b("ToeBase")).sub(at(foot));
      const flat = Math.hypot(toe.x, toe.z);
      // Flat on the peg, toes a little out
      point(
        foot,
        toe,
        new Vector3(flat, (standing ? -0.85 : -0.52) * flat, s * (standing ? 0.3 : 0.1) * flat),
      );
    }
  };

  const skin = gltf.skins[0];
  const inverse = read(skin.inverseBindMatrices).map((m) => new Matrix4().fromArray(m));
  const names = { 1: "hands", 4: "trousers", 5: "shoes", 6: "hoodie", 3: "neck" };
  /** The skin of the pose that the bones are in. */
  const dress = () => {
    const pose = skin.joints.map((j, i) => nodes[j].matrixWorld.clone().multiply(inverse[i]));
    const parts = new Map(Object.values(names).map((n) => [n, blank()]));
    const chin = at(bone("Head")).y + 0.12;
    gltf.meshes.forEach(({ primitives: [{ attributes, indices, material }] }) => {
      const name = names[material];
      if (!name) return;
      const part = parts.get(name);
      const [P, N, J, W, T] = ["POSITION", "NORMAL", "JOINTS_0", "WEIGHTS_0", "TEXCOORD_0"].map((k) =>
        read(attributes[k]),
      );
      P.forEach((p, v) => {
        const sum = new Vector3();
        const normal = new Vector3();
        const total = W[v].reduce((a, b) => a + b, 0);
        W[v].forEach((w, k) => {
          if (!w) return;
          const m = pose[J[v][k]];
          sum.addScaledVector(new Vector3(...p).applyMatrix4(m), w / total);
          normal.addScaledVector(new Vector3(...N[v]).transformDirection(m), w);
        });
        part.p.push(sum.toArray());
        part.n.push(normal.normalize().toArray());
        part.t.push(T[v].map((c) => c - Math.floor(c - 1e-6)));
      });
      const index = read(indices).map(([i]) => i);
      // The head is inside the helmet; only the neck can be seen.
      for (let i = 0; i < index.length; i += 3) {
        const face = index.slice(i, i + 3);
        if (name !== "neck" || face.every((v) => part.p[v][1] < chin)) part.i.push(...face);
      }
    });
    return parts;
  };
  const neck = () => at(bone("Neck")).toArray();
  sit();
  const parts = dress();
  const straight = neck();
  console.log("neck", straight, "back bends at", at(bone("Spine")).toArray());
  const poses = {
    tuck: { tuck: 0.2 },
    lean: { lean: 0.16, tuck: 0.03 },
    left: { steer: 0.28 },
    right: { steer: -0.28 },
    down: { down: true },
  };
  for (const [name, how] of Object.entries(poses)) {
    sit(how);
    console.log(
      name,
      "moves the neck by",
      neck().map((v, i) => +(v - straight[i]).toFixed(3)),
    );
    dress().forEach(({ p, n }, key) => {
      const part = parts.get(key);
      const moves = p.some((v, i) => v.some((c, j) => Math.abs(c - part.p[i][j]) > 0.004));
      if (moves) (part.poses ??= {})[name] = { p, n };
    });
  }
  parts.forEach(tidy);
  await pack(TO + "rider.bin.gz", parts, 7);
}

/** Drops corners that no triangle uses, in the order the triangles need them. */
function tidy(part) {
  const seen = new Map();
  const index = part.i.map((v) => {
    if (!seen.has(v)) seen.set(v, seen.size);
    return seen.get(v);
  });
  const order = [...seen.keys()];
  for (const k of ["p", "n", "t"]) part[k] = part[k].length ? order.map((v) => part[k][v]) : [];
  for (const pose of Object.values(part.poses ?? {}))
    for (const k of ["p", "n"]) pose[k] = order.map((v) => pose[k][v]);
  part.i = index;
}

/** Paints a patch over with what surrounds it, and gives it the same unevenness. */
async function without(file, patches) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, channels: c } = info;
  const get = (x, y, k) => data[(y * w + x) * c + k];
  for (const [x0, y0, x1, y1] of patches.map((p) => p.map((v) => Math.round(v * w))))
    for (let k = 0; k < c; k++) {
      const mean = (x, y, dx, dy) => {
        let sum = 0;
        for (let i = -6; i <= 6; i++) sum += get(x + dx * i, y + dy * i, k);
        return sum / 13;
      };
      const out = [];
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const u = (x - x0) / (x1 - x0);
          const v = (y - y0) / (y1 - y0);
          // Nearer sides count more.
          const near = [1 / (u + 0.02), 1 / (1.02 - u), 1 / (v + 0.02), 1 / (1.02 - v)];
          const side = [mean(x0, y, 0, 1), mean(x1, y, 0, 1), mean(x, y0, 1, 0), mean(x, y1, 1, 0)];
          out.push([x, y, side.reduce((a, s, i) => a + s * near[i], 0) / near.reduce((a, b) => a + b)]);
        }
      out.forEach(([x, y, v]) => (data[(y * w + x) * c + k] = v));
    }
  return sharp(data, { raw: info });
}
const emblems = [
  [0.398, 0.594, 0.47, 0.664],
  [0.703, 0.608, 0.9, 0.804],
];
const picture = async (name, to, width, patches = []) => {
  const image = patches.length
    ? await without(BOY + "textures/" + name, patches)
    : sharp(BOY + "textures/" + name);
  const { size } = await image
    .removeAlpha()
    .resize(width)
    .webp({ quality: 84, smartSubsample: true })
    .toFile(TO + to);
  console.log(to, (size / 1024) | 0, "KB");
};
await picture("Wolf3D_Outfit_Top_baseColor.png", "hoodie-color.webp", 1024, emblems);
await picture("Wolf3D_Outfit_Top_normal.jpeg", "hoodie-normal.webp", 1024);
await picture("Wolf3D_Outfit_Bottom_baseColor.png", "trousers-color.webp", 512);
await picture("Wolf3D_Outfit_Bottom_normal.jpeg", "trousers-normal.webp", 512);
await picture("Wolf3D_Outfit_Footwear_baseColor.jpeg", "shoes-color.webp", 512);
await picture("Wolf3D_Outfit_Footwear_normal.jpeg", "shoes-normal.webp", 512);

// ------------------------------------------------------------------- Helmet

{
  const { gltf, read, nodes } = await open("src/assets/helmet/t1_helmet/");
  /** Mesh -> part, and the share of its triangles that is kept. */
  const wanted = {
    0: ["shell", 0.5],
    1: ["trim", 0.12],
    4: ["trim", 0.12],
    5: ["trim", 0.6],
    9: ["grille", 1],
    3: ["rubber", 0.14],
    7: ["liner", 0.07],
    6: ["visor", 0.3],
  };
  await MeshoptSimplifier.ready;
  const parts = new Map(["shell", "trim", "grille", "rubber", "liner", "visor"].map((n) => [n, blank()]));
  gltf.nodes.forEach((node, k) => {
    const wish = wanted[node.mesh];
    if (!wish) return;
    const [name, share] = wish;
    const part = parts.get(name);
    const { attributes, indices } = gltf.meshes[node.mesh].primitives[0];
    const m = nodes[k].matrixWorld;
    const upright = new Matrix4().copy(m).invert().transpose();
    // 36 cm of the file become one unit; it looks along x, like the bike.
    const P = read(attributes.POSITION).map((v) => {
      const q = new Vector3(...v).applyMatrix4(m);
      return [(q.z - 1) / 36, (q.y - 1) / 36, (-q.x - 1.6) / 36];
    });
    const N = read(attributes.NORMAL).map((v) => {
      const q = new Vector3(...v).applyMatrix4(upright).normalize();
      return [q.z, q.y, -q.x];
    });
    const [small] = MeshoptSimplifier.simplifyWithAttributes(
      new Uint32Array(read(indices).flat()),
      new Float32Array(P.flat()),
      3,
      new Float32Array(N.flat()),
      3,
      [0.4, 0.4, 0.4],
      null,
      Math.floor((gltf.accessors[indices].count * share) / 3) * 3,
      0.02,
    );
    const base = part.p.length;
    part.p.push(...P);
    part.n.push(...N);
    small.forEach((i) => part.i.push(i + base));
  });
  parts.forEach(tidy);
  await pack(TO + "helmet.bin.gz", parts, 1);
}
