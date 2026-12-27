/**
 * Breaks a picture into zeros and ones and puts the next one together from
 * them. The digits are read from the picture itself, so any image works.
 */
const SWEEP = 1050;
const FLIP = 0.34;

export type Shown = { image: HTMLImageElement; ground: string };

export function createDigits(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!;
  const mono =
    getComputedStyle(document.documentElement).getPropertyValue("--font-geist-mono") || "monospace";
  const lens = { x: 0, y: 0, r: 0, goal: 0 };
  let cols = 0;
  let rows = 0;
  let glyphs: HTMLCanvasElement;
  let light: Float32Array | undefined;
  let current: Shown | undefined;
  let before: HTMLCanvasElement | undefined;
  let began = 0;
  let frame = 0;
  let token = 0;

  const blank = (w: number, h: number) => {
    const sheet = document.createElement("canvas");
    sheet.width = w;
    sheet.height = h;
    return sheet;
  };
  /** Same placement as `object-fit: contain` on the project's own ground. */
  const place = (g: CanvasRenderingContext2D, { image, ground }: Shown, w: number, h: number) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, w, h);
    const fit = Math.min(w / image.naturalWidth, h / image.naturalHeight);
    const iw = image.naturalWidth * fit;
    const ih = image.naturalHeight * fit;
    g.drawImage(image, (w - iw) / 2, (h - ih) / 2, iw, ih);
  };
  const ready = (shown?: Shown) => Boolean(shown?.image.complete && shown.image.naturalWidth);

  const read = () => {
    light = undefined;
    if (!current || !ready(current) || !cols) return;
    const g = blank(cols, rows).getContext("2d", { willReadFrequently: true })!;
    place(g, current, cols, rows);
    const data = g.getImageData(0, 0, cols, rows).data;
    light = new Float32Array(cols * rows);
    let low = 1;
    let high = 0;
    for (let i = 0; i < light.length; i++) {
      const v = (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) / 255;
      light[i] = v;
      low = Math.min(low, v);
      high = Math.max(high, v);
    }
    // Pale and dark pictures both use the full range from faint to bright.
    for (let i = 0; i < light.length; i++)
      light[i] = 0.1 + 0.9 * ((light[i] - low) / Math.max(0.1, high - low)) ** 1.5;
  };

  const measure = () => {
    const ratio = Math.min(2, window.devicePixelRatio);
    const w = Math.round(canvas.clientWidth * ratio);
    const h = Math.round(canvas.clientHeight * ratio);
    if (!w || !h || (w === canvas.width && h === canvas.height && cols)) return;
    canvas.width = w;
    canvas.height = h;
    cols = Math.round(canvas.clientWidth / Math.max(7, Math.min(11, canvas.clientWidth / 58)));
    rows = Math.round((h / w) * cols * 0.7);
    const gw = Math.ceil(w / cols);
    const gh = Math.ceil(h / rows);
    glyphs = blank(gw * 2, gh);
    const g = glyphs.getContext("2d")!;
    g.fillStyle = "#f1f0ec";
    g.font = `500 ${gw * 1.5}px ${mono}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("0", gw / 2, gh / 2);
    g.fillText("1", gw * 1.5, gh / 2);
    read();
  };

  const paint = (now: number) => {
    const { width: w, height: h } = canvas;
    c.globalAlpha = 1;
    c.clearRect(0, 0, w, h);
    const t = before ? Math.max(0, (now - began) / SWEEP) : 2;
    if (before) c.drawImage(before, 0, 0, w, h);
    const cw = w / cols;
    const ch = h / rows;
    const beat = now / 90;
    for (let j = 0; j < rows; j++) {
      const y = Math.round(j * ch);
      const y2 = Math.round((j + 1) * ch);
      for (let i = 0; i < cols; i++) {
        const chance = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1;
        const order = ((i / cols) * 0.35 + (j / rows) * 0.65) * 0.62 + chance * 0.38;
        const phase = (t - order * (1 - FLIP)) / FLIP;
        const under =
          lens.r > 1 &&
          Math.hypot((i + 0.5) * cw - lens.x, (j + 0.5) * ch - lens.y) < lens.r * (0.72 + chance * 0.4);
        if (phase <= 0 && !under) continue;
        const x = Math.round(i * cw);
        const x2 = Math.round((i + 1) * cw);
        c.globalAlpha = 1;
        c.clearRect(x, y, x2 - x, y2 - y);
        if (phase >= 1 && !under) continue;
        c.fillStyle = "#080909";
        c.fillRect(x, y, x2 - x, y2 - y);
        c.globalAlpha = light?.[j * cols + i] ?? 0.15;
        const bit = Math.floor(beat * (0.25 + chance) + chance * 9) % 2;
        c.drawImage(
          glyphs,
          (bit * glyphs.width) / 2,
          0,
          glyphs.width / 2,
          glyphs.height,
          x,
          y,
          x2 - x,
          y2 - y,
        );
      }
    }
    if (t >= 1) before = undefined;
  };

  const step = (now: number) => {
    lens.r += (lens.goal - lens.r) * 0.16;
    if (!lens.goal && lens.r < 2) lens.r = 0;
    paint(now);
    frame = before || lens.r ? requestAnimationFrame(step) : 0;
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(step);
  };

  const size = new ResizeObserver(() => {
    measure();
    if (!frame && cols && before) paint(began);
  });
  size.observe(canvas);
  measure();

  return {
    /** Hold the present view, then turn it into the next picture once that has loaded. */
    show(next: Shown) {
      measure();
      if (!cols) return;
      const mine = ++token;
      const held = blank(canvas.width, canvas.height);
      const g = held.getContext("2d")!;
      g.fillStyle = "#080909";
      g.fillRect(0, 0, held.width, held.height);
      if (current && ready(current)) place(g, current, held.width, held.height);
      g.drawImage(canvas, 0, 0);
      cancelAnimationFrame(frame);
      frame = 0;
      before = held;
      current = next;
      began = performance.now();
      paint(began);
      const start = () => {
        if (mine !== token) return;
        read();
        began = performance.now();
        wake();
      };
      if (ready(next)) start();
      else {
        next.image.loading = "eager";
        next.image.decode().then(start, start);
      }
    },
    /** What is on screen already, without a change. */
    set(next: Shown) {
      token++;
      current = next;
      before = undefined;
      if (ready(next)) read();
      else next.image.addEventListener("load", read, { once: true });
    },
    /** The picture turns back into digits around the pointer. */
    look(x?: number, y?: number) {
      if (x === undefined || y === undefined) {
        lens.goal = 0;
        return;
      }
      const box = canvas.getBoundingClientRect();
      const scale = canvas.width / box.width;
      lens.x = (x - box.left) * scale;
      lens.y = (y - box.top) * scale;
      lens.goal = canvas.width * 0.2;
      wake();
    },
    stop() {
      token++;
      cancelAnimationFrame(frame);
      size.disconnect();
      c.clearRect(0, 0, canvas.width, canvas.height);
    },
  };
}
