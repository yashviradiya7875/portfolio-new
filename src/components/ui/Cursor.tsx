"use client";

import { useEffect, useRef } from "react";
import { gsap } from "../motion/gsap";

/**
 * A disc that names the action under the pointer (data-cursor="..."). The
 * system cursor stays visible, so nothing depends on this.
 */
export function Cursor() {
  const ref = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const mm = gsap.matchMedia();
    mm.add("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
      const x = gsap.quickTo(element, "x", { duration: 0.45, ease: "power3.out" });
      const y = gsap.quickTo(element, "y", { duration: 0.45, ease: "power3.out" });
      const move = (e: PointerEvent) => {
        x(e.clientX);
        y(e.clientY);
        const label = (e.target as Element | null)?.closest?.<HTMLElement>("[data-cursor]")?.dataset.cursor;
        if (label) {
          element.dataset.label = label;
          if (text.current) text.current.textContent = label;
        } else {
          delete element.dataset.label;
        }
      };
      const hide = () => delete element.dataset.label;
      window.addEventListener("pointermove", move, { passive: true });
      window.addEventListener("click", hide);
      document.documentElement.addEventListener("pointerleave", hide);
      return () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("click", hide);
        document.documentElement.removeEventListener("pointerleave", hide);
      };
    });
    return () => mm.revert();
  }, []);

  return (
    <div ref={ref} className="cursor" aria-hidden="true">
      <div className="cursor__disc">
        <span ref={text} />
      </div>
    </div>
  );
}
