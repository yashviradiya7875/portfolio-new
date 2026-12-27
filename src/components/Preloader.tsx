"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { onSceneReady, sceneSignals } from "@/scene/signals";
import { gsap, prefersReducedMotion } from "./motion/gsap";
import { finishIntro, introHasPlayed } from "./motion/intro";

/** Longest the curtain may stay, whatever is still loading, in ms. */
const PATIENCE = 3600;
/** Shortest time in which the name can write itself, in ms. */
const PACE = 1500;

/** Fixed on the server, so both sides agree on the first digits. */
const firstBit = (i: number) => ((i * 7 + 3) % 5) % 2;

/**
 * Zeros and ones turn into the name as the page loads. The progress is real:
 * fonts, the still image and the first 3D frame. A failure never blocks it.
 */
export function Preloader({ name, line }: { name: string; line: string }) {
  const words = name.split(/\s+/);
  const root = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);

  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    // Coming back from a case study there is nothing left to load.
    if (introHasPlayed() || prefersReducedMotion()) {
      sceneSignals.ignition = 1;
      element.style.display = "none";
      finishIntro();
      return;
    }

    sceneSignals.ignition = 0;
    const letters = [...element.querySelectorAll<HTMLElement>("[data-bit]")];
    const began = performance.now();
    let loaded = 0;
    let shown = 0;
    let flickered = 0;
    let left = false;
    const context = gsap.context(() => {});

    const leave = () => {
      if (left) return;
      left = true;
      gsap.ticker.remove(draw);
      context.add(() => {
        gsap.to(sceneSignals, { ignition: 1, duration: 1.7, ease: "power2.inOut" });
        gsap
          .timeline({ onComplete: () => setDone(true) })
          .to(element.firstElementChild, { yPercent: -30, autoAlpha: 0, duration: 0.45, ease: "power2.in" })
          .to(element, { clipPath: "inset(0% 0% 100% 0%)", duration: 0.8, ease: "power3.inOut" }, 0.2);
      });
      finishIntro();
    };

    const draw = () => {
      const passed = performance.now() - began;
      const goal = Math.min(loaded / 3, passed / PACE);
      shown += (goal - shown) * 0.16;
      if (goal === 1 && shown > 0.985) shown = 1;
      const flicker = passed - flickered > 70;
      if (flicker) flickered = passed;
      letters.forEach((letter, i) => {
        const settled = shown >= (i + 1) / letters.length;
        letter.toggleAttribute("data-set", settled);
        if (flicker && !settled) letter.dataset.bit = Math.random() < 0.5 ? "0" : "1";
      });
      if (bar.current) bar.current.style.transform = `scaleX(${shown})`;
      if (count.current) count.current.textContent = String(Math.round(shown * 100)).padStart(3, "0");
      if (shown === 1) leave();
    };
    gsap.ticker.add(draw);

    let active = true;
    const once = () => {
      if (active) loaded += 1;
    };
    void document.fonts.ready.then(once);
    const poster = document.querySelector<HTMLImageElement>("[data-poster]");
    if (poster)
      void poster
        .decode()
        .catch(() => {})
        .then(once);
    else once();
    const offScene = onSceneReady(once);
    const timeout = window.setTimeout(leave, PATIENCE);

    return () => {
      active = false;
      offScene();
      window.clearTimeout(timeout);
      gsap.ticker.remove(draw);
      context.revert();
      sceneSignals.ignition = 1;
    };
  }, []);

  if (done) return null;
  return (
    <div ref={root} className="preloader" aria-hidden="true">
      <div className="preloader__name">
        {words.map((word, w) => (
          <span key={w} className="preloader__word">
            {[...word].map((letter, i) => (
              <span key={i} data-bit={firstBit(w * words[0].length + i)}>
                <span>{letter}</span>
              </span>
            ))}
          </span>
        ))}
      </div>
      <div className="shell absolute inset-x-0 bottom-8">
        <div className="h-px bg-line">
          <div ref={bar} className="h-full origin-left scale-x-0 bg-bone" />
        </div>
        <div className="label mt-4 flex justify-between text-silver">
          <span>{line}</span>
          <span ref={count}>000</span>
        </div>
      </div>
    </div>
  );
}
