/** Hosts like Vercel accept 4.5 MB in one request. */
const ROOM = 4 * 1024 * 1024;
/** Still larger than anything the website shows. */
const LONGEST = 3200;

/** Makes a large photo small enough to send. The server gives it its final size. */
export async function shrink(file: File): Promise<File> {
  if (file.size <= ROOM) return file;
  const tooLarge = new Error("This picture is too large to send. Save it as a JPG below 4 MB and try again.");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw tooLarge;
  const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw tooLarge;
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // WebP keeps transparency.
  for (const quality of [0.95, 0.9, 0.82, 0.7]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", quality));
    if (blob && blob.size <= ROOM) return new File([blob], file.name, { type: blob.type });
  }
  throw tooLarge;
}
