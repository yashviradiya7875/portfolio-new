"use client";

import { useEffect, useRef } from "react";
import { gsap, prefersReducedMotion } from "../motion/gsap";

/**
 * Lays a binary version of the neighbouring photograph over it, then removes it
 * digit by digit while the visitor scrolls. Transparent parts stay transparent. The whole veil
 * is drawn once. Scrolling only touches the cells that change.
 *
 * Phones arrive fast and load slowly. So plain digits wait where the photograph
 * is still missing, and the change takes its time however quick the swipe was.
 */
type Props = {
  /** Where the photograph appears first, as fractions of its frame. */
  focus: [number, number];
};

/** Always the same number for the same place, between 0 and 1. */
const chance = (x: number, y: number) => Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;

export function CodeVeil({ focus }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [fx, fy] = focus;

  useEffect(() => {
    const canvas = ref.current;
    const stage = canvas?.parentElement;
    const image = stage?.querySelector("img");
    const track = canvas?.closest<HTMLElement>("[data-threshold]");
    const pen = canvas?.getContext("2d");
    if (!canvas || !stage || !image || !track || !pen || prefersReducedMotion()) return;

    let layer: HTMLCanvasElement | null = null;
    let cells: Array<{ x: number; y: number; at: number }> = [];
    let cw = 0;
    let ch = 0;
    let gone = 0;
    let near = false;
    let resolved = false;
    let shown = 0;
    let width = 0;
    let alive = true;
    const small = window.matchMedia("(max-width: 1023px)").matches;

    /** How far the photograph should have come through. On phones it begins on arrival. */
    const wanted = () => {
      const { top, height } = track.getBoundingClientRect();
      const progress = -top / Math.max(1, height - stage.clientHeight);
      const [from, to] = small ? [-0.06, 0.74] : [0.14, 0.8];
      return Math.min(1, Math.max(0, (progress - from) / (to - from)));
    };

    const apply = (p: number) => {
      if (!layer) return;
      let next = gone;
      while (next < cells.length && cells[next].at < p) {
        pen.clearRect(cells[next].x, cells[next].y, cw, ch);
        next += 1;
      }
      while (next > 0 && cells[next - 1].at >= p) {
        next -= 1;
        const { x, y } = cells[next];
        pen.drawImage(layer, x, y, cw, ch, x, y, cw, ch);
      }
      gone = next;
    };

    const tick = (_: number, ms: number) => {
      if (!near || !resolved) return;
      const goal = wanted();
      if (Math.abs(goal - shown) < 0.0005) return;
      const dt = Math.min(ms / 1000, 0.05);
      // Never faster than the eye can follow.
      const step = (goal - shown) * (1 - Math.exp(-9 * dt));
      shown += Math.min(dt * 1.1, Math.max(-dt * 1.1, step));
      if (Math.abs(goal - shown) < 0.002) shown = goal;
      apply(shown);
    };
    gsap.ticker.add(tick);

    const photograph = async () => {
      if (!image.complete || !image.naturalWidth) return null;
      // Safari hands out an empty bitmap of a picture it has not decoded yet.
      await image.decode().catch(() => {});
      try {
        // naturalWidth follows srcset density. The bitmap has the true pixels.
        const bitmap = await createImageBitmap(image);
        const probe = document.createElement("canvas").getContext("2d")!;
        probe.drawImage(bitmap, 0, 0, 8, 8);
        if (!probe.getImageData(4, 4, 1, 1).data[3]) throw new Error("empty bitmap");
        return { source: bitmap, width: bitmap.width, height: bitmap.height, done: () => bitmap.close() };
      } catch {
        const { naturalWidth, naturalHeight } = image;
        return { source: image, width: naturalWidth, height: naturalHeight, done: () => {} };
      }
    };

    const draw = async () => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      if (!near || !w) return;
      const photo = await photograph();
      if (!alive) return photo?.done();
      // The plain digits may be asked for last, but never cover the real ones.
      if (!photo && resolved) return;
      width = w;
      const ratio = Math.min(window.devicePixelRatio, 1.5);
      cw = Math.round((w < 1024 ? 8 : 11) * ratio);
      ch = Math.round(cw * 1.6);
      const sparse = w === window.innerWidth;
      const columns = Math.ceil((w * ratio) / cw);
      const rows = Math.ceil((h * ratio) / ch);
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);

      // The same crop that object-fit: cover gives the photograph.
      const [px, py] = getComputedStyle(image)
        .objectPosition.split(" ")
        .map((v) => parseFloat(v) / 100);
      const sample = document.createElement("canvas");
      sample.width = columns;
      sample.height = rows;
      const s = sample.getContext("2d", { willReadFrequently: true })!;
      if (photo) {
        const scale = Math.max(w / photo.width, h / photo.height);
        s.imageSmoothingQuality = "high";
        s.drawImage(
          photo.source,
          (photo.width - w / scale) * px,
          (photo.height - h / scale) * py,
          (columns * cw) / ratio / scale,
          (rows * ch) / ratio / scale,
          0,
          0,
          columns,
          rows,
        );
        photo.done();
      } else {
        // Pale above, so the words stay clear. The rest is the green of the fields.
        s.fillStyle = "#e4e9e6";
        s.fillRect(0, 0, columns, rows);
        s.fillStyle = "#38463c";
        s.fillRect(0, Math.round(rows * 0.34), columns, rows);
      }
      const data = s.getImageData(0, 0, columns, rows).data;

      layer = document.createElement("canvas");
      layer.width = canvas.width;
      layer.height = canvas.height;
      const c = layer.getContext("2d")!;
      const family = getComputedStyle(document.documentElement).getPropertyValue("--font-geist-mono");
      c.font = `600 ${Math.round(ch * 0.86)}px ${family || "monospace"}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      cells = [];
      const reach = Math.hypot(Math.max(fx, 1 - fx) * w, Math.max(fy, 1 - fy) * h);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < columns; x++) {
          const o = (y * columns + x) * 4;
          if (data[o + 3] < 40) continue;
          const [r, g, b] = [data[o], data[o + 1], data[o + 2]];
          const tone = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
          c.fillStyle = `rgb(8 9 9 / ${data[o + 3] / 255})`;
          c.fillRect(x * cw, y * ch, cw, ch);
          // Pale skies stay sparse, so the figure and the land carry the picture.
          if (!sparse || tone < 0.76 || chance(y, x) < 0.035) {
            const lift = 0.35 + tone * 0.75;
            const [red, green, blue] = [r * lift + 14, g * lift + 16, b * lift + 14].map(Math.round);
            c.fillStyle = `rgb(${red} ${green} ${blue} / ${data[o + 3] / 255})`;
            c.fillText(chance(x, y) < 0.5 ? "0" : "1", (x + 0.5) * cw, (y + 0.54) * ch);
          }
          const far = Math.hypot(((x + 0.5) / columns - fx) * w, ((y + 0.5) / rows - fy) * h) / reach;
          cells.push({ x: x * cw, y: y * ch, at: far * 0.72 + Math.random() * 0.28 });
        }
      }
      cells.sort((a, b) => a.at - b.at);
      pen.clearRect(0, 0, canvas.width, canvas.height);
      pen.drawImage(layer, 0, 0);
      gone = 0;
      canvas.dataset.ready = "true";
      if (photo) {
        resolved = true;
        apply(shown);
      }
    };
    const arrived = () => {
      void draw();
      // The photograph that follows is next in line, then the ride, see createScene.ts.
      const next = track.parentElement?.querySelector<HTMLImageElement>(".world__sky-photo img");
      if (near && next) next.loading = "eager";
    };
    // Without its photograph the page is not left in the dark.
    const lost = () => {
      if (image.naturalWidth) return;
      resolved = true;
      pen.clearRect(0, 0, canvas.width, canvas.height);
      canvas.dataset.ready = "true";
      layer = null;
    };
    image.addEventListener("load", arrived);
    image.addEventListener("error", lost);

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        near = true;
        image.fetchPriority = "high";
        image.loading = "eager";
        if (image.complete && image.naturalWidth) arrived();
        else void draw();
      },
      { rootMargin: small ? "700% 0px" : "200% 0px" },
    );
    observer.observe(track);
    let timer = 0;
    const resize = () => {
      window.clearTimeout(timer);
      // Phones change height whenever the address bar moves. Only width counts.
      timer = window.setTimeout(() => stage.clientWidth !== width && void draw(), 200);
    };
    window.addEventListener("resize", resize);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.removeEventListener("resize", resize);
      observer.disconnect();
      image.removeEventListener("load", arrived);
      image.removeEventListener("error", lost);
      gsap.ticker.remove(tick);
    };
  }, [fx, fy]);

  return <canvas ref={ref} aria-hidden="true" className="code-veil" />;
}
