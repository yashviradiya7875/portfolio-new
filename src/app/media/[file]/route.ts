import { readFile } from "node:fs/promises";
import path from "node:path";
import { MEDIA } from "@/content/store";

/** Pictures added through the admin panel do not exist at build time, so they are served from here. */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const type = /^[\w-]+\.(webp|jpg)$/.exec(file)?.[1];
  if (!type) return new Response(null, { status: 404 });
  const data = await readFile(path.join(/* turbopackIgnore: true */ MEDIA, file)).catch(() => null);
  if (!data) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": type === "jpg" ? "image/jpeg" : "image/webp",
      // Every upload gets a new name, so a file never changes.
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
