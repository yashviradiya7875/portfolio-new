import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type Sharp } from "sharp";
import { getUser } from "@/admin/account";
import { slugify } from "@/content/schema";
import { MEDIA } from "@/content/store";

const LIMIT = 30 * 1024 * 1024;
/** Longest side in pixels. */
const SIZES: Record<string, number> = { cover: 2000, wide: 2600, photo: 2600, share: 1200 };
const FORMATS = ["jpeg", "png", "webp", "gif", "tiff", "heif"];

const refuse = (error: string, status = 400) => Response.json({ error }, { status });

/** The average colour along the edge, so a cover melts into its panel. */
async function edge(image: Sharp) {
  const n = 24;
  const data = await image
    .clone()
    .resize(n, n, { fit: "fill" })
    .flatten({ background: "#111313" })
    .removeAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer();
  const sum = [0, 0, 0];
  let count = 0;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (x && y && x < n - 1 && y < n - 1) continue;
      count++;
      for (let c = 0; c < 3; c++) sum[c] += data[(y * n + x) * 3 + c];
    }
  return `#${sum
    .map((v) =>
      Math.round(v / count)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

export async function POST(request: Request) {
  if (!(await getUser()))
    return refuse("You are signed out. Sign in again in another tab, then add the picture once more.", 401);
  // Only the panel itself may send files.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || new URL(origin).host !== host)
    return refuse("This request did not come from the admin panel.", 403);
  if (!(Number(request.headers.get("content-length")) <= LIMIT))
    return refuse("This picture is larger than 30 MB.", 413);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const kind = String(form?.get("kind"));
  if (!(file instanceof File) || !(kind in SIZES)) return refuse("No picture arrived.");

  try {
    const input = Buffer.from(await file.arrayBuffer());
    const meta = await sharp(input).metadata();
    if (!FORMATS.includes(meta.format ?? "")) return refuse("Use a JPG, PNG or WebP picture.");
    const size = SIZES[kind];
    // Turned upright. Camera and location data are left behind.
    const upright = sharp(input, { limitInputPixels: 120_000_000 }).rotate();
    const fitted =
      kind === "share"
        ? upright.resize(1200, 630, { fit: "cover" }).flatten({ background: "#080909" }).jpeg({ quality: 88 })
        : upright
            .resize(size, size, { fit: "inside", withoutEnlargement: true })
            .webp({ quality: kind === "photo" ? 90 : 86 });
    const { data, info } = await fitted.toBuffer({ resolveWithObject: true });
    const picture = sharp(data);

    const name = `${slugify(file.name.replace(/\.[^.]*$/, "")).slice(0, 40) || "picture"}-${randomBytes(5).toString("hex")}`;
    const src = `${name}.${kind === "share" ? "jpg" : "webp"}`;
    await mkdir(MEDIA, { recursive: true });
    await writeFile(path.join(/* turbopackIgnore: true */ MEDIA, src), data);
    const result: Record<string, unknown> = { src: `/media/${src}`, width: info.width, height: info.height };
    return Response.json({ image: result, background: kind === "cover" ? await edge(picture) : undefined });
  } catch (error) {
    console.error("Upload failed:", error);
    return refuse("This picture could not be read. Photos from an iPhone have to be saved as JPG first.");
  }
}
