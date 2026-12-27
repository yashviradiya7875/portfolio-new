"use client";

import { useLayoutEffect } from "react";
import { gsap, ScrollTrigger, SplitText } from "./gsap";
import { afterIntro } from "./intro";

const all = (selector: string) => gsap.utils.toArray<HTMLElement>(selector);

type Cleanups = Array<() => void>;

/**
 * Measuring and splitting text is expensive. Each element is prepared shortly
 * before it scrolls into view instead of all of them during page load.
 */
function whenNear(selector: string, context: gsap.Context, prepare: (element: HTMLElement) => void) {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        context.add(() => prepare(entry.target as HTMLElement));
      });
    },
    { rootMargin: "50% 0px" },
  );
  all(selector).forEach((element) => observer.observe(element));
  return () => observer.disconnect();
}

/** Headings rise out of a mask, line by line. */
function splitHeading(element: HTMLElement, cleanups: Cleanups) {
  const isHero = element.dataset.split === "hero";
  const split = SplitText.create(element, {
    type: "lines",
    linesClass: "split-line",
    mask: "lines",
    aria: "none",
    autoSplit: true,
    onSplit(self) {
      const tween = gsap.from(self.lines, {
        yPercent: 112,
        duration: isHero ? 1.2 : 0.9,
        stagger: isHero ? 0.1 : 0.08,
        paused: isHero,
        scrollTrigger: isHero ? undefined : { trigger: element, start: "top 86%", once: true },
      });
      if (isHero) cleanups.push(afterIntro(() => tween.delay(0.35).restart(true)));
      return tween;
    },
  });
  cleanups.push(() => split.revert());
}

function revealBlock(element: HTMLElement, cleanups: Cleanups) {
  const isHero = element.dataset.reveal === "hero";
  const tween = gsap.from(element, {
    autoAlpha: 0,
    y: 28,
    duration: 1,
    paused: isHero,
    scrollTrigger: isHero ? undefined : { trigger: element, start: "top 90%", once: true },
  });
  if (isHero) cleanups.push(afterIntro(() => tween.delay(0.8).restart(true)));
}

/** Statements about sequence are told in sequence: first the act, then the rest. */
function statement(element: HTMLElement) {
  const parts = element.querySelectorAll("[data-part]");
  const settle = element.querySelectorAll("[data-settle]");
  const timeline = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: settle.length
      ? { trigger: element, start: "top bottom", end: "bottom 98%", scrub: 0.6 }
      : { trigger: element, start: "top 88%", end: "center 56%", scrub: 0.6 },
  });
  if (settle.length) {
    // "Until the idea feels right": the words shuffle until they do.
    const offsets = [
      [-60, 34, -7],
      [46, -40, 5],
      [-34, -26, 9],
      [70, 30, -5],
      [-50, 44, 6],
      [40, -30, -8],
      [64, 24, 4],
    ];
    timeline.from(settle, {
      x: (i) => offsets[i % offsets.length][0],
      y: (i) => offsets[i % offsets.length][1],
      rotation: (i) => offsets[i % offsets.length][2],
      opacity: 0.42,
      stagger: 0.12,
      duration: 1,
      ease: "power2.out",
    });
  } else {
    timeline
      .from(parts[0], { clipPath: "inset(-10% 100% -10% 0%)", duration: 1 })
      .from(parts[1], { opacity: 0, x: 60, duration: 0.9 }, ">-0.1");
  }
}

function litWords(element: HTMLElement, cleanups: Cleanups) {
  const split = SplitText.create(element, { type: "words", aria: "none" });
  gsap.from(split.words, {
    opacity: 0.42,
    stagger: 0.1,
    ease: "none",
    scrollTrigger: { trigger: element, start: "top 80%", end: "bottom 45%", scrub: 0.5 },
  });
  cleanups.push(() => split.revert());
}

function depth() {
  all("[data-parallax]").forEach((element) => {
    const amount = Number(element.dataset.parallax);
    gsap.fromTo(
      element,
      { yPercent: amount },
      {
        yPercent: -amount,
        ease: "none",
        scrollTrigger: {
          trigger: element.parentElement,
          start: "top bottom",
          end: "bottom top",
          scrub: true,
        },
      },
    );
  });
  all("[data-zoom]").forEach((element) => {
    gsap.from(element, {
      scale: 1.14,
      ease: "none",
      scrollTrigger: { trigger: element, start: "top bottom", end: "center center", scrub: true },
    });
  });
}

/** The line starts as zeros and ones and is read into words while scrolling. */
function decodeLine(element: HTMLElement, cleanups: Cleanups) {
  const text = element.textContent ?? "";
  const plain = document.createElement("span");
  plain.className = "sr-only";
  plain.textContent = text;
  const shown = document.createElement("span");
  shown.ariaHidden = "true";
  text.split(" ").forEach((word, w) => {
    if (w) shown.append(" ");
    const group = shown.appendChild(document.createElement("span"));
    group.className = "inline-block whitespace-nowrap";
    [...word].forEach((letter, i) => {
      const cell = group.appendChild(document.createElement("span"));
      cell.className = "inline-block";
      cell.dataset.bit = String((w * 5 + i * 7) % 3 ? 0 : 1);
      cell.appendChild(document.createElement("span")).textContent = letter;
    });
  });
  element.replaceChildren(plain, shown);
  const cells = [...shown.querySelectorAll<HTMLElement>("[data-bit]")];
  const read = (progress: number) => {
    const settled = progress * cells.length;
    cells.forEach((cell, i) => {
      cell.toggleAttribute("data-set", i < settled);
      // Digits just ahead of the reading position are the restless ones.
      if (i >= settled && i < settled + 6) cell.dataset.bit = Math.random() < 0.5 ? "0" : "1";
    });
  };
  ScrollTrigger.create({
    trigger: element,
    start: "top 88%",
    end: "bottom 52%",
    onUpdate: (self) => read(self.progress),
    onRefresh: (self) => read(self.progress),
  });
  cleanups.push(() => element.replaceChildren(text));
}

/**
 * One orchestrator per page. Sections stay server-rendered and declare what
 * should happen through data attributes, so content is complete without this.
 */
export function PageMotion() {
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference)", (context) => {
      const cleanups: Cleanups = [];
      // The hero has to be in position before the first paint.
      all("[data-split='hero']").forEach((el) => splitHeading(el, cleanups));
      all("[data-reveal='hero']").forEach((el) => revealBlock(el, cleanups));
      cleanups.push(
        whenNear("[data-split]:not([data-split='hero'])", context, (el) => splitHeading(el, cleanups)),
        whenNear("[data-reveal]:not([data-reveal='hero'])", context, (el) => revealBlock(el, cleanups)),
        whenNear("[data-lit]", context, (el) => litWords(el, cleanups)),
        whenNear("[data-statement]", context, statement),
        whenNear("[data-decode]", context, (el) => decodeLine(el, cleanups)),
      );
      return () => cleanups.forEach((fn) => fn());
    });
    mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", depth);

    const refresh = () => ScrollTrigger.refresh();
    void document.fonts.ready.then(refresh);
    return () => mm.revert();
  }, []);
  return null;
}
