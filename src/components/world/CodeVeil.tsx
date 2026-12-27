"use client";

import { useEffect, useRef } from "react";
import { prefersReducedMotion, ScrollTrigger } from "../motion/gsap";

/**
 * Lays a binary version of the neighbouring photograph over it, then removes it
 * digit by digit while the visitor scrolls. Transparent parts stay transparent. The whole veil
 * is drawn once. Scrolling only touches the cells that change.
 */
type Props = {
  /** Where the photograph appears first, as fractions of its frame. */
  focus: [number, number];
  start?: string;
  end?: string;
  /** Share of the picture that has resolved at the end. The rest stays code. */
  resolve?: number;
};

export function CodeVeil({ focus, start = "top top", end = "bottom bottom", resolve = 1 }: Props) {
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
    let width = 0;
    let alive = true;

    const apply = (progress: number) => {
      if (!layer) return;
      const p = Math.min(1, Math.max(0, (progress - 0.14) / 0.66)) * resolve;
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

    const trigger = ScrollTrigger.create({
      trigger: track,
      start,
      end,
      onUpdate: (self) => apply(self.progress),
      onRefresh: (self) => apply(self.progress),
    });

    const draw = async () => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      if (!near || !image.naturalWidth || !w) return;
      // naturalWidth follows srcset density. The bitmap has the true pixels.
      const photo = await createImageBitmap(image);
      if (!alive) return photo.close();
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
      const scale = Math.max(w / photo.width, h / photo.height);
      const sw = (columns * cw) / ratio / scale;
      const sh = (rows * ch) / ratio / scale;
      const sample = document.createElement("canvas");
      sample.width = columns;
      sample.height = rows;
      const s = sample.getContext("2d", { willReadFrequently: true })!;
      s.imageSmoothingQuality = "high";
      s.drawImage(
        photo,
        (photo.width - w / scale) * px,
        (photo.height - h / scale) * py,
        sw,
        sh,
        0,
        0,
        columns,
        rows,
      );
      photo.close();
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
          if (!sparse || tone < 0.76 || Math.random() < 0.035) {
            const lift = 0.35 + tone * 0.75;
            c.fillStyle = `rgb(${r * lift + 14} ${g * lift + 16} ${b * lift + 14} / ${data[o + 3] / 255})`;
            c.fillText(Math.random() < 0.5 ? "0" : "1", (x + 0.5) * cw, (y + 0.54) * ch);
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
      apply(trigger.progress);
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        near = true;
        image.loading = "eager";
        void image
          .decode()
          .catch(() => {})
          .then(draw);
      },
      { rootMargin: "150% 0px" },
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
      trigger.kill();
    };
  }, [fx, fy, start, end, resolve]);

  return <canvas ref={ref} aria-hidden="true" className="code-veil" />;
}
