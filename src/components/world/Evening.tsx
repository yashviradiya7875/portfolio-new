"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { gsap, prefersReducedMotion } from "../motion/gsap";
import { createSea, type Sea } from "./sea";

/** A stage that stays while the sun goes down with the scroll. */
export function Evening({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = root.current!;
    const place = track.querySelector<HTMLElement>(".evening__sea")!;
    if (prefersReducedMotion()) return;
    let sea: Sea | null = null;
    let canvas: HTMLCanvasElement | null = null;
    let day = -1;
    let scale = 1;
    let slow = 0;
    let started = 0;
    let near = false;

    const fit = () => {
      if (!sea) return;
      const sharp = Math.min(window.devicePixelRatio, 1.5) * scale;
      sea.resize(Math.round(place.clientWidth * sharp), Math.round(place.clientHeight * sharp));
    };
    const leave = () => {
      sea?.dispose();
      canvas?.remove();
      sea = canvas = null;
    };
    const arrive = async () => {
      const mine = document.createElement("canvas");
      canvas = mine;
      const made = await createSea(mine).catch(() => null);
      if (canvas !== mine || !made) return made?.dispose();
      mine.addEventListener("webglcontextlost", leave);
      place.append(mine);
      sea = made;
      day = -1;
      started = 0;
      fit();
    };
    const resized = new ResizeObserver(fit);
    resized.observe(place);
    // Only there while somebody is close to it.
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting === near) return;
        near = entry.isIntersecting;
        if (near) void arrive();
        else leave();
      },
      { rootMargin: "100% 0px" },
    );
    watch.observe(track);

    const tick = (time: number, ms: number) => {
      if (!sea) return;
      const box = track.getBoundingClientRect();
      const high = window.innerHeight;
      if (box.top > high || box.bottom < 0) return;
      const goal = gsap.utils.clamp(0, 1, -box.top / (box.height - high));
      day = day < 0 ? goal : day + (goal - day) * (1 - Math.exp(-Math.min(ms, 60) / 260));
      sea.draw(time % 3600, day);
      track.style.setProperty("--day", day.toFixed(3));
      // A device that cannot follow gets fewer points, not fewer pictures.
      started += 1;
      if (started > 30 && ms < 200) slow = slow * 0.95 + ms * 0.05;
      if (slow > 24 && scale > 0.5) {
        scale *= 0.8;
        slow = 0;
        started = 0;
        fit();
      }
    };
    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      watch.disconnect();
      resized.disconnect();
      leave();
    };
  }, []);

  return (
    <div ref={root} className="evening text-bone">
      <div className="evening__stage">
        <div className="evening__sea" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
