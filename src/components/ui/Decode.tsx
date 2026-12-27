"use client";

import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../motion/gsap";

/**
 * Text that passes through zeros and ones when it changes, when it becomes
 * active, or when the link around it is pointed at. The real words stay in place for assistive tech and
 * hold the width, so nothing around it moves.
 */
export function Decode({ children: text, active }: { children: string; active?: boolean }) {
  const shown = useRef<HTMLSpanElement>(null);
  const first = useRef(true);

  useEffect(() => {
    const element = shown.current;
    if (!element) return;
    let frame = 0;
    const run = () => {
      if (prefersReducedMotion()) return;
      cancelAnimationFrame(frame);
      const began = performance.now();
      const length = 180 + text.length * 22;
      const step = (now: number) => {
        const settled = Math.floor(((now - began) / length) * text.length);
        element.textContent = [...text]
          .map((c, i) => (i < settled || c === " " ? c : (Math.floor(now / 55) * 7 + i * 13) % 3 ? "0" : "1"))
          .join("");
        if (settled < text.length) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
    element.textContent = text;
    if (!first.current && active !== false) run();
    first.current = false;
    const host = element.closest("a, button");
    host?.addEventListener("pointerenter", run);
    return () => {
      cancelAnimationFrame(frame);
      host?.removeEventListener("pointerenter", run);
    };
  }, [text, active]);

  return (
    <span className="relative inline-block whitespace-nowrap">
      <span className="opacity-0">{text}</span>
      <span
        ref={shown}
        aria-hidden="true"
        className="absolute inset-0 overflow-clip [overflow-clip-margin:0.3em]"
      >
        {text}
      </span>
    </span>
  );
}
