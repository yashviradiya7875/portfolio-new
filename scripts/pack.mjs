/**
 * Writes models in the small format that src/scene/ride/parts.ts reads.
 *
 * Layout: header length, JSON header, then per part position (int16), uv
 * (uint16, if it has any), index (uint16) and normal (int8). Every coordinate
 * is stored after the other, as differences, which packs far smaller. Other
 * poses of a part follow at the end of it: how far each corner moves (int16),
 * and half of how far its normal turns (int8).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { gzipSync } from "node:zlib";

/** `parts`: name -> { p: [[x, y, z]], n: [[x, y, z]], t: [[u, v]] or null, i: [index], poses: name -> { p, n } } */
export async function pack(file, parts, range) {
  const header = [];
  const chunks = [];
  const planes = (rows, size, Type, scale) => {
    const out = new Type(rows.length * size);
    for (let j = 0; j < size; j++) {
      let last = 0;
      rows.forEach((row, i) => {
        const v = Math.round(row[j] * scale);
        out[j * rows.length + i] = v - last;
        last = v;
      });
    }
    chunks.push(Buffer.from(out.buffer));
  };
  parts.forEach((part, name) => {
    if (part.p.length > 65535) throw new Error(`${name} has too many corners`);
    const box = [0, 1, 2].map((a) =>
      part.p.reduce(([lo, hi], v) => [Math.min(lo, v[a]), Math.max(hi, v[a])], [1e9, -1e9]),
    );
    if (box.flat().some((v) => Math.abs(v) > range)) throw new Error(`${name} is out of range`);
    const uv = part.t?.length > 0;
    const poses = Object.entries(part.poses ?? {});
    header.push({ name, corners: part.p.length, index: part.i.length, uv, poses: poses.map(([n]) => n) });
    planes(part.p, 3, Int16Array, 32767 / range);
    if (uv) planes(part.t, 2, Uint16Array, 65535);
    planes(
      part.i.map((i) => [i]),
      1,
      Uint16Array,
      1,
    );
    planes(part.n, 3, Int8Array, 127);
    const moved = (to, from) => to.map((row, i) => row.map((v, j) => v - from[i][j]));
    poses.forEach(([, pose]) => {
      planes(moved(pose.p, part.p), 3, Int16Array, 32767 / range);
      planes(moved(pose.n, part.n), 3, Int8Array, 63);
    });
    console.log(
      name,
      part.p.length,
      part.i.length / 3,
      JSON.stringify(box.map((b) => b.map((v) => +v.toFixed(2)))),
    );
  });
  let json = JSON.stringify({ range, parts: header });
  while ((json.length + 4) % 4) json += " ";
  const size = Buffer.alloc(4);
  size.writeUInt32LE(json.length);
  // Every chunk starts on an even byte.
  const even = chunks.map((c) => (c.length % 2 ? Buffer.concat([c, Buffer.alloc(1)]) : c));
  const packed = gzipSync(Buffer.concat([size, Buffer.from(json), ...even]), { level: 9 });
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, packed);
  console.log(file, (packed.length / 1024) | 0, "KB");
}

/** Reads the numbers behind one accessor of a glTF file, one row per corner. */
export function reader(gltf, bin) {
  const kinds = {
    5121: ["readUInt8", 1],
    5123: ["readUInt16LE", 2],
    5125: ["readUInt32LE", 4],
    5126: ["readFloatLE", 4],
  };
  return (index) => {
    const a = gltf.accessors[index];
    const view = gltf.bufferViews[a.bufferView];
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    const [get, bytes] = kinds[a.componentType];
    const stride = view.byteStride ?? size * bytes;
    const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, i) =>
      Array.from({ length: size }, (_, j) => bin[get](start + i * stride + j * bytes)),
    );
  };
}
