import sharp from "sharp";
import { listStored, readStored } from "@/content/files";
import { PHONE_WIDTHS, WIDTHS } from "@/content/widths";

const NAME = /^[\w-]+\.(webp|jpg)$/;

/** Each size is made once and then kept, like a static file. */
export const dynamic = "force-static";

export async function generateStaticParams() {
  const files = (await listStored("media")).filter((file) => NAME.test(file));
  return PHONE_WIDTHS.flatMap((width) => files.map((file) => ({ width: String(width), file })));
}

/**
 * Pictures from the panel in the width a screen needs. Vercel resizes files from
 * the public folder only and would send these in full, up to 2 MB each.
 */
export async function GET(_: Request, { params }: { params: Promise<{ width: string; file: string }> }) {
  const { width, file } = await params;
  if (!NAME.test(file) || !WIDTHS.some((w) => String(w) === width))
    return new Response(null, { status: 404 });
  const stored = await readStored(`media/${file}`);
  if (!stored) return new Response(null, { status: 404 });
  const data = await sharp(stored.data)
    .resize({ width: Number(width), withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      // Every upload gets a new name, so a file never changes.
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
