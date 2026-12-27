/** Writes the pictures into public/ride, large and small. */
import sharp from "sharp";
import { fileURLToPath } from "node:url";
const T = fileURLToPath(new URL("../../public/ride/", import.meta.url));
const N = 1024,
  g = (f) =>
    sharp("tex/" + f + ".jpg")
      .resize(N, N, { kernel: "lanczos3" })
      .grayscale()
      .normalise({ lower: 0.5, upper: 99.5 })
      .raw()
      .toBuffer();
const [d, h, r] = await Promise.all(["asphalt_02_diff", "asphalt_02_disp", "asphalt_02_rough"].map(g));
const soft = await sharp(h, { raw: { width: N, height: N, channels: 1 } })
  .blur(10)
  .grayscale()
  .raw()
  .toBuffer();
const c = (v) => Math.max(0, Math.min(255, v));
const o = Buffer.alloc(N * N * 3);
for (let i = 0; i < N * N; i++) {
  o[i * 3] = c(150 + (h[i] - soft[i]) * 2);
  o[i * 3 + 1] = d[i];
  o[i * 3 + 2] = r[i];
}
const im = sharp(o, { raw: { width: N, height: N, channels: 3 } });
const out = async (s, f) => console.log(f, ((await s.toFile(T + f)).size / 1024) | 0);
await out(im.clone().webp({ quality: 78, smartSubsample: true }), "tarmac.webp");
await out(im.clone().resize(512).webp({ quality: 78, smartSubsample: true }), "tarmac-small.webp");
for (const f of ["trees", "strips"]) {
  const n = f == "strips" ? "grass" : f;
  await out(
    sharp(`out/${f}.png`).webp({
      quality: 60,
      alphaQuality: 30,
      smartSubsample: true,
      effort: 6,
      exact: true,
    }),
    n + ".webp",
  );
  await out(
    sharp(`out/${f}.png`)
      .resize(1024, 512)
      .webp({ quality: 66, alphaQuality: 50, smartSubsample: true, effort: 6, exact: true }),
    n + "-small.webp",
  );
}
