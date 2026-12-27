import { listStored, readStored } from "@/content/files";

const NAME = /^[\w-]+\.(webp|jpg)$/;

/** Pictures known at build time are served like any other static file. */
export async function generateStaticParams() {
  return (await listStored("media")).filter((file) => NAME.test(file)).map((file) => ({ file }));
}

/** Pictures added through the admin panel do not exist at build time, so they are served from here. */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const type = NAME.exec(file)?.[1];
  if (!type) return new Response(null, { status: 404 });
  const stored = await readStored(`media/${file}`);
  if (!stored) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(stored.data), {
    headers: {
      "Content-Type": type === "jpg" ? "image/jpeg" : "image/webp",
      // Every upload gets a new name, so a file never changes.
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
