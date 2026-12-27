import { BufferAttribute, BufferGeometry } from "three";
import { unpack } from "./unpack";

/** Reads a model that scripts/pack.mjs wrote: one geometry per named part. */
export async function loadParts<Name extends string>(url: string) {
  const buffer = await unpack(url);
  const length = new Uint32Array(buffer, 0, 1)[0];
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length))) as {
    range: number;
    parts: Array<{ name: Name; corners: number; index: number; uv: boolean; poses?: string[] }>;
  };
  let at = 4 + length;
  /** Undoes the differences and puts the coordinates back side by side. */
  const planes = <T extends Int16Array | Uint16Array | Int8Array>(
    Type: new (from: ArrayBuffer | number, at?: number, count?: number) => T,
    count: number,
    size: number,
    step: number,
  ) => {
    const from = new Type(buffer, at, count * size);
    const out = new Type(count * step);
    for (let j = 0; j < size; j++) {
      const carry = new Type(1);
      for (let i = 0; i < count; i++) {
        carry[0] += from[j * count + i];
        out[i * step + j] = carry[0];
      }
    }
    at += from.byteLength + (from.byteLength % 2);
    return out;
  };
  const parts = new Map(
    header.parts.map(({ name, corners, index, uv, poses }) => {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(planes(Int16Array, corners, 3, 4), 4, true));
      if (uv) geometry.setAttribute("uv", new BufferAttribute(planes(Uint16Array, corners, 2, 2), 2, true));
      geometry.setIndex(new BufferAttribute(planes(Uint16Array, index, 1, 1), 1));
      geometry.setAttribute("normal", new BufferAttribute(planes(Int8Array, corners, 3, 4), 4, true));
      if (poses?.length) {
        const position: BufferAttribute[] = [];
        const normal: BufferAttribute[] = [];
        poses.forEach((pose) => {
          const p = new BufferAttribute(planes(Int16Array, corners, 3, 3), 3, true);
          const turned = Float32Array.from(planes(Int8Array, corners, 3, 3), (v) => v / 63);
          const n = new BufferAttribute(turned, 3);
          p.name = n.name = pose;
          position.push(p);
          normal.push(n);
        });
        geometry.morphAttributes = { position, normal };
        geometry.morphTargetsRelative = true;
      }
      return [name, geometry] as const;
    }),
  );
  /** Coordinates are stored as shares of this. Scale the mesh by it. */
  return { parts, range: header.range };
}
