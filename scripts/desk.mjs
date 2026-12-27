/**
 * Packs what lies on the desk: `node scripts/desk.mjs <folder>`.
 *
 * Journal, pen, compass, plant, the wood of the table and the room that polished
 * things mirror are scans from Poly Haven (CC0). `<folder>` holds them as
 * downloaded: models/<name>/m.gltf with its files at 2k for binder_notebook,
 * stationery_supplies, seadogs_compass and potted_plant_04, and in tex/ the
 * pictures of wood_table_worn (wood_Diffuse, wood_nor_gl, wood_Rough) and
 * warm_restaurant_night as room.hdr.
 *
 * One unit is a centimetre. All four models share one picture, a quarter each.
 */
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { Matrix4, Object3D, Vector3 } from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { pack, reader } from "./pack.mjs";

const FROM = process.argv[2].replace(/[\\/]*$/, "/");
const TO = "public/ride/";
const TILES = ["seadogs_compass", "binder_notebook", "stationery_supplies", "potted_plant_04"];
/** Part -> nodes of the file. Every part stands on y = 0 and turns around its middle. */
const PARTS = {
  compass: [0, ["seadogs_compass", "seadogs_compass_lid"]],
  needle: [0, ["seadogs_compass_needle"]],
  journal: [1, ["binder_notebook_closed"]],
  pen: [2, ["stationery_supplies_pen_fancy"]],
  plant: [3, ["potted_plant_04_plant"]],
  pot: [3, ["potted_plant_04_pot", "potted_plant_04_ground", "potted_plant_04_dirt"]],
};
const parts = new Map();
/** Parts that keep the place they have beside another one. */
const WITH = { needle: "compass", plant: "pot" };
const middles = {};
for (const [name, [tile, names]] of Object.entries(PARTS)) {
  const folder = `${FROM}models/${TILES[tile]}/`;
  const gltf = JSON.parse(await readFile(folder + "m.gltf", "utf8"));
  const read = reader(gltf, await readFile(folder + gltf.buffers[0].uri));
  const part = { p: [], n: [], t: [], i: [] };
  for (const node of gltf.nodes.filter((n) => names.includes(n.name))) {
    const o = new Object3D();
    if (node.translation) o.position.fromArray(node.translation);
    if (node.rotation) o.quaternion.fromArray(node.rotation);
    if (node.scale) o.scale.fromArray(node.scale);
    o.updateMatrix();
    const upright = new Matrix4().copy(o.matrix).invert().transpose();
    for (const { attributes, indices } of gltf.meshes[node.mesh].primitives) {
      const base = part.p.length;
      read(attributes.POSITION).forEach((v) =>
        part.p.push(new Vector3(...v).applyMatrix4(o.matrix).multiplyScalar(100).toArray()),
      );
      read(attributes.NORMAL).forEach((v) =>
        part.n.push(new Vector3(...v).transformDirection(upright).toArray()),
      );
      read(attributes.TEXCOORD_0).forEach(([u, v]) =>
        part.t.push([
          ((u - Math.floor(u - 1e-6)) * 0.998 + 0.001 + (tile % 2)) / 2,
          ((v - Math.floor(v - 1e-6)) * 0.998 + 0.001 + (tile >> 1)) / 2,
        ]),
      );
      part.i.push(...read(indices).map(([i]) => i + base));
    }
  }
  const box = [0, 1, 2].map((a) =>
    part.p.reduce(([lo, hi], v) => [Math.min(lo, v[a]), Math.max(hi, v[a])], [1e9, -1e9]),
  );
  middles[name] = [(box[0][0] + box[0][1]) / 2, box[1][0], (box[2][0] + box[2][1]) / 2];
  parts.set(name, part);
}
parts.forEach((part, name) => {
  const from = middles[WITH[name] ?? name];
  part.p = part.p.map((v) => v.map((c, i) => c - from[i]));
});
await pack(TO + "desk.bin.gz", parts, 32);

const said = async (name, image) => {
  const { size } = await image.toFile(TO + name);
  console.log(name, (size / 1024) | 0, "KB");
};
const atlas = async (kind, size) =>
  sharp({ create: { width: size, height: size, channels: 3, background: "#808080" } })
    .composite(
      await Promise.all(
        TILES.map(async (t, i) => ({
          input: await sharp(`${FROM}models/${t}/textures/${t}_${kind}_2k.jpg`)
            .resize(size / 2)
            .toBuffer(),
          left: ((i % 2) * size) / 2,
          top: ((i >> 1) * size) / 2,
        })),
      ),
    )
    .webp({ quality: 80, smartSubsample: true, effort: 6 });
await said("desk-color.webp", await atlas("diff", 2048));
await said("desk-color-small.webp", await atlas("diff", 1024));
await said("desk-normal.webp", await atlas("nor_gl", 1024));
await said("desk-surface.webp", await atlas("arm", 1024));

const wood = (name, size) => sharp(`${FROM}tex/wood_${name}.jpg`).resize(size);
await said("wood-color.webp", wood("Diffuse", 2048).webp({ quality: 72, smartSubsample: true, effort: 6 }));
await said("wood-color-small.webp", wood("Diffuse", 1024).webp({ quality: 72, effort: 6 }));
// Slope of the surface in red and green, roughness in blue
{
  const size = 1024;
  const [n, r] = await Promise.all([
    wood("nor_gl", size).removeAlpha().raw().toBuffer(),
    wood("Rough", size).grayscale().normalise().raw().toBuffer(),
  ]);
  const out = Buffer.from(n);
  for (let i = 0; i < size * size; i++) out[i * 3 + 2] = r[i];
  await said(
    "wood-surface.webp",
    sharp(out, { raw: { width: size, height: size, channels: 3 } }).webp({
      quality: 80,
      smartSubsample: true,
    }),
  );
}
// The room: light without limit is folded into 0..1, see lens.ts.
{
  const loader = new HDRLoader();
  loader.setDataType(1015);
  const bytes = await readFile(FROM + "tex/room.hdr");
  const { data, width, height } = loader.parse(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
  const out = Buffer.alloc(width * height * 3);
  for (let i = 0; i < width * height; i++)
    for (let k = 0; k < 3; k++) {
      const v = data[i * 4 + k];
      out[i * 3 + k] = Math.round(255 * Math.sqrt(v / (1 + v)));
    }
  await said(
    "room.webp",
    sharp(out, { raw: { width, height, channels: 3 } }).webp({ quality: 82, smartSubsample: true }),
  );
}
