/**
 * Packs the camera in src/assets/camera for the web: `node scripts/camera.mjs`.
 *
 * "Vintage Leica Camera" by geralt0033, CC BY 4.0, see its license.txt. The
 * licence asks for the credit on the page /credits.
 *
 * The lens axis becomes the origin and 100 of the model's units become 1. Parts
 * that move are kept apart.
 */
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { pack, reader } from "./pack.mjs";

const FROM = "src/assets/camera/vintage_leica_camera/";
const TO = "public/ride/";
/** Lens axis, and the depth inside the lens where the aperture sits. */
const ORIGIN = [42.71, -17.21, 88];
const RANGE = 4;
const MOVING = {
  barrel: ["Cylinder.017", "Cylinder.019", "Circle"],
  lever: ["Vert.002", "Cylinder.021"],
  dial: ["Circle.001"],
  button: ["Cylinder.004"],
  wind: ["Circle.006"],
};
/** The black ball of glass is replaced by a lens one can look through. */
const LEFT_OUT = ["Sphere"];

const gltf = JSON.parse(await readFile(FROM + "scene.gltf", "utf8"));
const bin = await readFile(FROM + "scene.bin");
const read = reader(gltf, bin);

const parts = new Map(["body", ...Object.keys(MOVING)].map((k) => [k, { p: [], n: [], t: [], i: [] }]));
gltf.nodes.forEach((node) => {
  const child = node.children?.map((c) => gltf.nodes[c]).find((c) => c.mesh !== undefined);
  if (!child || LEFT_OUT.includes(node.name)) return;
  const name = Object.keys(MOVING).find((k) => MOVING[k].includes(node.name)) ?? "body";
  const part = parts.get(name);
  const m = node.matrix;
  const { attributes, indices } = gltf.meshes[child.mesh].primitives[0];
  const base = part.p.length;
  const turn = ([x, y, z], w) => [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + w * m[12 + r]);
  read(attributes.POSITION).forEach((v) => part.p.push(turn(v, 1).map((c, i) => (c - ORIGIN[i]) / 100)));
  read(attributes.NORMAL).forEach((v) => {
    const n = turn(v, 0);
    const l = Math.hypot(...n) || 1;
    part.n.push(n.map((c) => c / l));
  });
  part.t.push(...read(attributes.TEXCOORD_0));
  part.i.push(...read(indices).map(([i]) => i + base));
});

await pack(TO + "camera.bin.gz", parts, RANGE);

const picture = (name, to, width, quality) =>
  sharp(`${FROM}textures/${name}.png`)
    .resize(width)
    .webp({ quality, smartSubsample: true })
    .toFile(TO + to);
const made = await Promise.all([
  picture("Material_baseColor", "camera-color.webp", 2048, 82),
  picture("Material_baseColor", "camera-color-small.webp", 1024, 80),
  picture("Material_normal", "camera-normal.webp", 2048, 86),
  picture("Material_normal", "camera-normal-small.webp", 1024, 84),
  picture("Material_metallicRoughness", "camera-surface.webp", 1024, 84),
]);
console.log(made.map((m) => `${m.width}px ${(m.size / 1024) | 0} KB`).join(", "));
