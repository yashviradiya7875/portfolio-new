"use client";

import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../motion/gsap";

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ramp = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Distance to a line between two points. */
const segment = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
};

/**
 * What each drawing shows. x runs from -aspect to aspect, y from -1 (top) to 1,
 * t is time in seconds. The result is how bright the digit there is.
 */
const drawings = {
  /** A wave turns into a digital signal: electronics becoming systems. */
  signal: (x: number, y: number, t: number, aspect: number) => {
    const wave = Math.sin((x / aspect) * 9 - t * 1.4);
    const hard = mix(1, 14, ramp(x / aspect, -0.35, 0.55));
    const level = (-0.52 * Math.tanh(wave * hard)) / Math.tanh(hard);
    const slope = Math.abs(Math.cos((x / aspect) * 9 - t * 1.4)) * hard * (1 - Math.tanh(wave * hard) ** 2);
    const line = ramp(Math.abs(y - level) / (1 + slope * 0.6), 0.1, 0.02);
    const under = y * level > 0 && Math.abs(y) < Math.abs(level) ? 0.2 : 0;
    return Math.max(line, under, Math.abs(y) < 0.03 ? 0.22 : 0);
  },
  /** A drop that fills and beats: the blood management system. */
  drop: (x: number, y: number, t: number) => {
    const low = 0.3;
    const half = 0.572 * Math.max(0, (y + 0.92) / 1.04) ** 1.35;
    // Distance to the outline: a circle below, a curved cone above it.
    const inside = y > 0.12 ? 0.6 - Math.hypot(x, y - low) : (half - Math.abs(x)) * 0.86;
    const beat = (t % 1.7) / 1.7;
    if (inside < 0) {
      const ring = Math.abs(-inside - 0.1 - beat * 0.5);
      return y > -0.5 && ring < 0.035 ? 0.42 * (1 - beat) : 0;
    }
    if (inside < 0.065) return 1;
    if (inside < 0.12) return 0;
    const surface = -0.02 + 0.05 * Math.sin(x * 6 + t * 2.2) + 0.03 * Math.sin(x * 11 - t * 1.6);
    if (y < surface) return 0;
    const shine = Math.hypot(x + 0.24, (y - 0.38) * 0.7) < 0.08 ? 0.4 : 0;
    return 0.42 + shine + 0.28 * Math.exp(-beat * 5);
  },
  /** Interface, logic and data, with a request running through all three. */
  stack: (x: number, y: number, t: number) => {
    const run = (t * 0.4) % 1;
    for (let k = 0; k < 3; k++) {
      const cy = -0.64 + k * 0.62;
      const reach = Math.abs(x) / 1.12 + Math.abs(y - cy) / 0.27;
      const lit = Math.exp(-((run * 3 - 0.5 - k) ** 2) * 6);
      if (reach < 1) {
        if (reach > 0.86) return 1;
        const ripple = Math.max(0, Math.sin(reach * 14 - t * 6)) * lit;
        return 0.14 + 0.3 * lit + 0.5 * ripple;
      }
      // The front edges have a thickness.
      if (y > cy && Math.abs(x) / 1.12 + Math.abs(y - cy - 0.08) / 0.27 < 1) return 0.45;
    }
    // Wires at the corners, and the request on its way down.
    if (Math.abs(Math.abs(x) - 1.08) < 0.022 && y > -0.62 && y < 0.62) return 0.3;
    return Math.abs(x) < 0.035 && Math.abs(y + 0.75 - run * 1.6) < 0.14 ? 1 : 0;
  },
  /** A website builds itself: the college, then line after line of text. */
  website: (x: number, y: number, t: number) => {
    const ax = Math.abs(x);
    if (ax > 1.12 || Math.abs(y) > 0.9) return 0;
    if (ax > 1.07 || Math.abs(y) > 0.845) return 0.85;
    // The bar of the browser, with its three buttons and the address.
    if (y < -0.62) {
      if (y > -0.665) return 0.6;
      for (const at of [-0.95, -0.82, -0.69]) if (Math.hypot(x - at, y + 0.75) < 0.05) return 1;
      return x > -0.5 && x < 0.95 && Math.abs(y + 0.75) < 0.045 ? 0.3 : 0;
    }
    const run = t % 9;
    const built = Math.min(run / 2.2, 1) * Math.min(1, (9 - run) / 0.6);
    // The college rises from its steps: roof, columns, ground.
    if (y < 0.22) {
      if (y < 0.18 - built * 0.8) return 0;
      const roof = y > -0.56 && y < -0.3 && ax < (y + 0.56) * 2.6;
      const beam = y >= -0.3 && y < -0.23 && ax < 0.72;
      const column = y >= -0.23 && y < 0.1 && ax < 0.66 && Math.abs(((x + 0.66) % 0.264) - 0.132) < 0.05;
      const steps = y >= 0.1 && ax < 0.72 + (y > 0.14 ? 0.12 : 0);
      return roof || beam || steps ? 0.9 : column ? 0.75 : 0.1;
    }
    const widths = [0.62, 1.7, 1.84, 1.3];
    const line = Math.floor((y - 0.3) / 0.13);
    if (line < 0 || line > 3 || (y - 0.3) % 0.13 > 0.065) return 0;
    const typed =
      Math.min(1, Math.max(0, run - 2 - line * 0.75) / 0.75) * widths[line] * Math.min(1, (9 - run) / 0.6);
    const along = x + 0.92;
    if (along < 0 || along > typed) return 0;
    return typed < widths[line] && typed - along < 0.07 ? 1 : line ? 0.42 : 0.95;
  },
  /** The Y between the brackets of code: development around a brand. */
  studio: (x: number, y: number, t: number) => {
    const breath = 0.5 + 0.5 * Math.sin(t * 1.3);
    const ax = Math.abs(x);
    const open = 0.8 + 0.07 * breath;
    const bracket = Math.min(
      segment(ax, y, open, -0.5, open + 0.32, 0),
      segment(ax, y, open + 0.32, 0, open, 0.5),
    );
    const mark = Math.min(segment(ax, y, 0, 0.06, 0.4, -0.58), segment(x, y, 0, 0.06, 0, 0.62));
    // Light travels down the letter and out through the brackets.
    const wave = (t * 0.55) % 2.2;
    const glint = Math.exp(-((ax + (y + 0.6) * 0.5 - wave) ** 2) * 22);
    return Math.max(
      ramp(mark, 0.115, 0.075) * mix(0.62, 1, glint),
      ramp(bracket, 0.075, 0.04) * mix(0.45, 1, glint),
      ramp(Math.min(mark, bracket), 0.34, 0.1) * 0.16 * (0.5 + breath * 0.5),
    );
  },
  /** An endless loop: explorations that never stop. */
  endless: (x: number, y: number, t: number) => {
    const c = 1.05;
    const r2 = x * x + y * y;
    const f = r2 * r2 - c * c * (x * x - y * y);
    const gx = 4 * x * r2 - 2 * c * c * x;
    const gy = 4 * y * r2 + 2 * c * c * y;
    const d = Math.abs(f) / Math.max(0.25, Math.hypot(gx, gy));
    const way = Math.atan2(y * 1.9, Math.abs(x) - 0.62) * Math.sign(x || 1);
    const flow = 0.5 + 0.5 * Math.sin(way - t * 1.8);
    return ramp(d, 0.13, 0.05) * mix(0.32, 1, flow ** 1.6) + ramp(d, 0.36, 0.1) * 0.12;
  },
};

export type Drawing = keyof typeof drawings;

/** A small animated picture set in zeros and ones. It only runs while visible. */
export function BitField({ drawing, dark = false }: { drawing: Drawing; dark?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const c = canvas?.getContext("2d");
    if (!canvas || !c) return;
    const mono =
      getComputedStyle(document.documentElement).getPropertyValue("--font-geist-mono") || "monospace";
    const still = prefersReducedMotion();
    const value = drawings[drawing];
    const ratio = Math.min(2, window.devicePixelRatio);
    let w = 0;
    let h = 0;
    let cell = 10;
    let glyphs: HTMLCanvasElement;
    let timer = 0;
    let grown = still ? 1 : 0;
    let time = 2;
    let last = 0;
    let seen = false;

    const measure = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      if (!w || !h) return;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      cell = Math.max(6.5, Math.min(11, Math.sqrt((w * h) / 2900 / 1.45)));
      glyphs = document.createElement("canvas");
      const gw = Math.ceil(cell * ratio);
      const gh = Math.ceil(cell * 1.45 * ratio);
      glyphs.width = gw * 2;
      glyphs.height = gh;
      const g = glyphs.getContext("2d")!;
      g.fillStyle = dark ? "#080909" : "#f1f0ec";
      g.font = `500 ${cell * 1.5 * ratio}px ${mono}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("0", gw / 2, gh / 2);
      g.fillText("1", gw * 1.5, gh / 2);
      paint();
    };
    const paint = () => {
      if (!w || !h) return;
      c.clearRect(0, 0, canvas.width, canvas.height);
      const line = cell * 1.45;
      const cols = Math.floor(w / cell);
      const rows = Math.floor(h / line);
      const gw = glyphs.width / 2;
      // Drawn to fit the shorter side, so no picture is ever cut.
      const unit = Math.min(h / 2, w / 2 / 1.25);
      const aspect = w / 2 / unit;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const x = ((i + 0.5) * cell - w / 2) / unit;
          const y = ((j + 0.5) * line - h / 2) / unit;
          const chance = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1;
          if (chance > grown * 1.02) continue;
          const light = Math.max(value(x, y, time, aspect), chance > 0.93 ? 0.09 : 0);
          if (light < 0.05) continue;
          const bit = (Math.floor(time * (0.4 + chance) + chance * 9) + i + j * 3) % 2;
          c.globalAlpha = Math.min(1, light);
          c.drawImage(
            glyphs,
            bit * gw,
            0,
            gw,
            glyphs.height,
            Math.round(i * cell * ratio),
            Math.round(j * line * ratio),
            gw,
            glyphs.height,
          );
        }
      }
    };
    // Twenty pictures a second are enough for digits, and cost little.
    const tick = (now: number) => {
      timer = requestAnimationFrame(tick);
      if (now - last < 48) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      time += dt;
      grown = Math.min(1, grown + dt * 1.1);
      paint();
    };
    const sight = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      cancelAnimationFrame(timer);
      if (seen && !still) timer = requestAnimationFrame(tick);
    });
    const size = new ResizeObserver(measure);
    void document.fonts.ready.then(() => {
      if (!canvas.isConnected) return;
      size.observe(canvas);
      sight.observe(canvas);
    });
    return () => {
      cancelAnimationFrame(timer);
      size.disconnect();
      sight.disconnect();
    };
  }, [drawing, dark]);

  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 size-full" />;
}
