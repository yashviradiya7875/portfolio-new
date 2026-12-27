"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { gsap } from "../motion/gsap";

let raise: (() => Promise<void>) | null = null;

/** Covers the page before a route change. Resolves at once if it can't. */
export const coverPage = () => raise?.() ?? Promise.resolve();

export function RouteCurtain() {
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const covered = useRef(false);
  const failsafe = useRef(0);

  useEffect(() => {
    const lower = () => {
      if (!covered.current) return;
      covered.current = false;
      window.clearTimeout(failsafe.current);
      gsap.to(ref.current, {
        yPercent: -100,
        y: 0,
        duration: 0.7,
        ease: "expo.inOut",
        onComplete: () => {
          gsap.set(ref.current, { autoAlpha: 0 });
        },
      });
    };
    lower();
    raise = () =>
      new Promise((resolve) => {
        covered.current = true;
        gsap.fromTo(
          ref.current,
          { yPercent: 100, y: 0, autoAlpha: 1 },
          { yPercent: 0, duration: 0.55, ease: "expo.inOut", overwrite: true, onComplete: resolve },
        );
        failsafe.current = window.setTimeout(lower, 4000);
      });
    return () => {
      raise = null;
    };
  }, [pathname]);

  return <div ref={ref} className="curtain" aria-hidden="true" />;
}
