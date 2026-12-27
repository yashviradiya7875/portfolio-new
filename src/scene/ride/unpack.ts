/** Fetches a gzipped file and unpacks it with the browser's own decoder. */
export async function unpack(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} is missing`);
  const buffer = await response.arrayBuffer();
  const magic = new Uint8Array(buffer, 0, 2);
  // Some hosts unpack .gz files on the way.
  if (magic[0] !== 0x1f || magic[1] !== 0x8b) return buffer;
  return new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
