"use client";

import Lenis, { type VirtualScrollData } from "lenis";
import { useEffect } from "react";
import { gsap, ScrollTrigger } from "./gsap";

/** After letting go, the page keeps 1/e of its speed for this many milliseconds. */
const GLIDE = 420;

/**
 * Leaves zooming with two fingers and swiping sideways to the browser, and
 * measures the finger. Lenis takes the speed per frame, which would make the
 * glide depend on how fast the phone draws.
 */
function readTouch(getLenis: () => Lenis) {
  let from = { x: 0, y: 0 };
  let ours: boolean | null = null;
  let path: Array<{ y: number; at: number }> = [];
  return ({ event }: VirtualScrollData) => {
    if (!("touches" in event)) return true;
    const touch = event.touches[0];
    const at = event.timeStamp;
    if (event.type === "touchstart" && touch) {
      from = { x: touch.clientX, y: touch.clientY };
      ours = null;
      path = [];
    }
    if (event.touches.length > 1 || (window.visualViewport?.scale ?? 1) > 1.01) ours = false;
    if (event.type === "touchmove" && touch) {
      ours ??= Math.abs(touch.clientY - from.y) >= Math.abs(touch.clientX - from.x);
      path = [...path.filter((p) => at - p.at < 100), { y: touch.clientY, at }];
    }
    if (event.type === "touchend" && ours) {
      const [first, last] = [path[0], path[path.length - 1]];
      // A finger that rests before it lifts does not throw the page.
      const thrown = first && last.at > first.at && at - last.at < 110;
      const speed = thrown ? Math.abs(last.y - first.y) / (last.at - first.at) : 0;
      getLenis().velocity = Math.min(speed * GLIDE, window.innerHeight * 3);
    }
    return ours !== false;
  };
}

/**
 * Smooths wheel and touch. Reduced-motion users keep the browser's own
 * scrolling. Lenis moves the real scroll position, so anchors, keyboard and
 * find-in-page continue to work. On phones it also keeps page and canvas in
 * step: the browser alone would move the words before the 3D objects.
 */
export function SmoothScroll() {
  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const lenis: Lenis = new Lenis({
        lerp: 0.11,
        syncTouch: true,
        // The distance is measured in readTouch. This is the matching way to slow down.
        touchInertiaExponent: 1,
        syncTouchLerp: 1000 / 60 / GLIDE,
        virtualScroll: readTouch(() => lenis),
        anchors: { duration: 1.4 },
        prevent: () => document.querySelector("dialog[open]") !== null,
      });
      const tick = (time: number) => lenis.raf(time * 1000);
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      return () => {
        gsap.ticker.remove(tick);
        gsap.ticker.lagSmoothing(500, 33);
        lenis.destroy();
      };
    });
    return () => mm.revert();
  }, []);
  return null;
}
