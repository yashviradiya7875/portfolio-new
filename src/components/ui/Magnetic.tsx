"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { gsap } from "../motion/gsap";

/** Leans its content towards a nearby mouse. Purely additive. */
export function Magnetic({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const mm = gsap.matchMedia();
    mm.add("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
      const x = gsap.quickTo(element, "x", { duration: 0.5, ease: "power3.out" });
      const y = gsap.quickTo(element, "y", { duration: 0.5, ease: "power3.out" });
      const move = (e: PointerEvent) => {
        const r = element.getBoundingClientRect();
        x((e.clientX - r.left - r.width / 2) * 0.22);
        y((e.clientY - r.top - r.height / 2) * 0.3);
      };
      const rest = () => {
        x(0);
        y(0);
      };
      element.addEventListener("pointermove", move);
      element.addEventListener("pointerleave", rest);
      return () => {
        element.removeEventListener("pointermove", move);
        element.removeEventListener("pointerleave", rest);
      };
    });
    return () => mm.revert();
  }, []);

  return (
    <span ref={ref} className={`inline-block ${className ?? ""}`}>
      {children}
    </span>
  );
}
