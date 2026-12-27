/**
 * Fetches and decodes a picture away from the page, with all its smaller
 * copies, so neither the page nor the graphics card has to stop for it.
 */
export type Asked = { id: number; url: string; flip: boolean; premultiply: boolean };
export type Level = { width: number; height: number; data: Uint8Array };
export type Answered = { id: number; levels: Level[] | null };

const scope = self as unknown as {
  onmessage: (e: MessageEvent<Asked>) => void;
  postMessage(message: Answered, transfer: Transferable[]): void;
};

scope.onmessage = async ({ data: { id, url, flip, premultiply } }) => {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(url);
    let from: ImageBitmap | OffscreenCanvas = await createImageBitmap(await response.blob(), {
      imageOrientation: flip ? "flipY" : "from-image",
      premultiplyAlpha: "none",
      colorSpaceConversion: "none",
    });
    const levels: Level[] = [];
    for (let { width, height } = from; ; width = Math.max(1, width >> 1), height = Math.max(1, height >> 1)) {
      const canvas = new OffscreenCanvas(width, height);
      const c = canvas.getContext("2d", { willReadFrequently: true })!;
      c.imageSmoothingQuality = "high";
      c.drawImage(from, 0, 0, width, height);
      if ("close" in from) from.close();
      from = canvas;
      const data = new Uint8Array(c.getImageData(0, 0, width, height).data.buffer);
      // Colour counts only as much as it covers, or every leaf gets a dark edge.
      if (premultiply)
        for (let i = 0; i < data.length; i += 4)
          for (let k = 0; k < 3; k++) data[i + k] = (data[i + k] * data[i + 3]) / 255;
      levels.push({ width, height, data });
      if (width === 1 && height === 1) break;
    }
    scope.postMessage(
      { id, levels },
      levels.map((l) => l.data.buffer),
    );
  } catch {
    scope.postMessage({ id, levels: null }, []);
  }
};
