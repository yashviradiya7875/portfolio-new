import {
  Box2,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Texture,
  Vector2,
  type WebGLRenderer,
} from "three";
import type { Answered, Asked, Level } from "./picture.worker";

/** Bytes that go to the graphics card in one frame. */
const PORTION = 900_000;

let worker: Worker | null = null;
let count = 0;
const waiting = new Map<number, (levels: Level[] | null) => void>();

function decode(url: string, flip: boolean, premultiply: boolean) {
  if (!worker) {
    worker = new Worker(new URL("./picture.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<Answered>) => {
      waiting.get(data.id)?.(data.levels);
      waiting.delete(data.id);
    };
    worker.onerror = () => {
      waiting.forEach((done) => done(null));
      waiting.clear();
    };
  }
  const id = count++;
  return new Promise<Level[]>((resolve, reject) => {
    waiting.set(id, (levels) => (levels ? resolve(levels) : reject(new Error(`${url} cannot be read`))));
    // A worker made from a file may not know the address of the page.
    worker!.postMessage({ id, url: new URL(url, location.href).href, flip, premultiply } satisfies Asked);
  });
}

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
/** Pictures wait for each other, so a frame never carries two portions. */
let queue: Promise<unknown> = Promise.resolve();

type Wish = {
  flip?: boolean;
  /** For cut-out pictures. */
  premultiply?: boolean;
  wanted?: () => boolean;
  prepare?: (texture: Texture) => void;
};

/**
 * Loads a picture without a pause anywhere: decoded in a worker, then handed to
 * the graphics card in portions, one per frame.
 */
export async function loadPicture(renderer: WebGLRenderer, url: string, wish: Wish = {}) {
  const { flip = false, premultiply = false, wanted = () => true, prepare } = wish;
  const levels =
    typeof OffscreenCanvas === "undefined"
      ? null
      : await decode(url, flip, premultiply).catch(() => null as Level[] | null);
  const texture = new Texture();
  texture.flipY = false;
  texture.minFilter = LinearMipmapLinearFilter;
  prepare?.(texture);
  if (!levels) {
    // Older browsers take it in one piece.
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} is missing`);
    const image = await createImageBitmap(await response.blob(), {
      imageOrientation: flip ? "flipY" : "from-image",
      premultiplyAlpha: premultiply ? "premultiply" : "none",
      colorSpaceConversion: "none",
    });
    texture.image = image;
    texture.needsUpdate = true;
    renderer.initTexture(texture);
    return { texture, width: image.width, height: image.height };
  }

  const { width, height } = levels[0];
  const turn = queue.then(async () => {
    // Room first, without a picture in it
    texture.image = { width, height };
    texture.mipmaps = levels.map((l) => ({ width: l.width, height: l.height })) as typeof texture.mipmaps;
    texture.source.dataReady = false;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    renderer.initTexture(texture);
    let sent = 0;
    for (const [i, level] of levels.entries()) {
      const source = new DataTexture(level.data, level.width, level.height);
      source.colorSpace = texture.colorSpace;
      source.minFilter = LinearFilter;
      const rows = Math.max(1, Math.floor(PORTION / (level.width * 4)));
      for (let y = 0; y < level.height; y += rows) {
        const to = Math.min(level.height, y + rows);
        const bytes = (to - y) * level.width * 4;
        if (sent + bytes > PORTION || (i === 0 && y === 0)) {
          await frame();
          sent = 0;
        }
        if (!wanted()) return;
        sent += bytes;
        const region = new Box2(new Vector2(0, y), new Vector2(level.width, to));
        renderer.copyTextureToTexture(source, texture, region, new Vector2(0, y), 0, i);
      }
    }
  });
  queue = turn.catch(() => {});
  await turn;
  return { texture, width, height };
}
