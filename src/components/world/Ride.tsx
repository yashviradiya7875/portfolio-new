"use client";

import Image, { getImageProps } from "next/image";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Light, Photo, Picture } from "@/content/types";
import { onRideFailed, onSceneFailed, sceneSignals } from "@/scene/signals";
import { gsap, ScrollTrigger } from "../motion/gsap";
import { Lines } from "../ui/Lines";

type Shot = Photo & { image: Picture };

/** Border of a print, in hundredths of the screen height. road.ts draws it. */
const BORDER = 1.6;
/** Height and distance from the top of the upright prints, one after another. */
const RHYTHM = [
  [66, 10],
  [48, 13],
  [58, 17],
];
const across = (photo: Shot, height: number) =>
  (photo.image.width / photo.image.height) * (height - BORDER * 2) + BORDER * 2;

/**
 * Whole photographs beside the road, in changing sizes. Two that share a place
 * are cut to one width. Everything is in hundredths of the screen height.
 */
function arrange(photos: Photo[], start: number) {
  const ready = photos.filter((photo): photo is Shot => Boolean(photo.image));
  const frames: Shot[][] = [];
  for (let i = 0; i < ready.length; i++) {
    const pair = ready[i].stack && i + 1 < ready.length;
    frames.push(pair ? [ready[i], ready[++i]] : [ready[i]]);
  }
  return frames.map((shots, i) => {
    if (shots.length > 1) {
      const slim = shots.reduce((sum, { image }) => sum + image.height / image.width, 0);
      return { shots, width: (66 - 3 - BORDER * 4) / slim + BORDER * 2, top: 10 };
    }
    const [shot] = shots;
    const [height, top] = shot.image.width > shot.image.height * 1.2 ? [48, 14] : RHYTHM[(start + i) % 3];
    return { shots, width: across(shot, height), top };
  });
}

/** Scrolled pixels per pixel of road. */
const PACE = 0.55;
const two = (n: number) => String(n).padStart(2, "0");

/**
 * The page side of the ride: words, buttons, scroll position and the hand that
 * turns the bike. src/scene/ride/road.ts draws everything else.
 */
export function Ride({ title, text, lights }: { title: string; text: string; lights: Light[] }) {
  const stretches = useMemo(
    () => lights.map((light, i) => ({ ...light, frames: arrange(light.photos, i) })),
    [lights],
  );
  const photos = useMemo(() => stretches.flatMap((s) => s.frames.flatMap((f) => f.shots)), [stretches]);
  const root = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const shown: Shot | undefined = photos[index];
  const go = (step: number) => setIndex((i) => (i + step + photos.length) % photos.length);

  useLayoutEffect(() => {
    const ride = root.current;
    if (!ride) return;
    const track = ride.querySelector<HTMLElement>(".ride__track")!;
    const handle = ride.querySelector<HTMLElement>(".ride__bike")!;
    const opening = ride.querySelector<HTMLElement>(".ride__title")!;
    const finder = ride.querySelector<HTMLElement>(".finder")!;
    const count = finder.querySelector<HTMLElement>(".finder__count")!;
    const mm = gsap.matchMedia();
    const signal = sceneSignals.road;

    mm.add("(prefers-reduced-motion: no-preference) and (min-height: 480px)", (context) => {
      if (sceneSignals.failed) return;
      ride.classList.add("ride--live");
      let travel = 0;
      let turn = 0;
      /** Scroll spent on the way through the lens. */
      let lead = 0;
      let places: Array<{ left: number; right: number; top: number; bottom: number }> = [];
      const frame = { x: 0, y: 0, w: 0, h: 0, at: -1 };
      let width = window.innerWidth;
      let position = -1;
      let visible = false;
      /** Furthest point since the last change of direction. */
      let turned = 0;

      const measure = () => {
        travel = Math.max(0, track.scrollWidth - ride.clientWidth);
        turn = window.innerHeight * 1.35;
        lead = window.innerHeight * 2.1;
        ride.style.setProperty("--travel", `${lead + travel * PACE + turn}px`);
        const origin = track.getBoundingClientRect();
        places = [...track.querySelectorAll(".ride__photo")].map((photo) => {
          const { left, right, top, bottom } = photo.getBoundingClientRect();
          return {
            left: left - origin.left,
            right: right - origin.left,
            top: top - origin.top,
            bottom: bottom - origin.top,
          };
        });
        position = -1;
      };
      measure();

      const trigger = ScrollTrigger.create({ trigger: ride, start: "top top", end: "bottom bottom" });
      const observer = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting), {
        rootMargin: "20% 0px",
      });
      observer.observe(ride);

      // The bike can be turned by hand and swings back when it is let go.
      let grabbed: number | null = null;
      let start = 0;
      const down = (e: PointerEvent) => {
        grabbed = e.clientX;
        start = signal.drag;
        handle.setPointerCapture(e.pointerId);
      };
      const move = (e: PointerEvent) => {
        if (grabbed !== null) signal.drag = start + (e.clientX - grabbed) * 0.011;
      };
      const up = () => {
        if (grabbed === null) return;
        grabbed = null;
        // The shortest way home.
        signal.drag = Math.atan2(Math.sin(signal.drag), Math.cos(signal.drag));
      };
      handle.addEventListener("pointerdown", down);
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", up);
      handle.addEventListener("pointercancel", up);

      const tick = (_: number, ms: number) => {
        if (!visible) return;
        const delta = Math.min(ms / 1000, 0.05);
        const scrolled = window.scrollY - trigger.start - lead;
        ride.toggleAttribute("data-ready", sceneSignals.rideReady);
        // The way through the lens waits for the scene, and is never skipped by a quick swipe.
        const through = sceneSignals.rideReady ? gsap.utils.clamp(0, 1, 1 + scrolled / lead) : 0;
        const stride = (through - signal.lens) * (1 - Math.exp(-7 * delta));
        signal.lens += gsap.utils.clamp(-1.3 * delta, 1.3 * delta, stride);
        // Scrolling up turns the bike around. A trembling finger does not.
        const along = Math.max(0, scrolled);
        if (through < 0.5) {
          signal.course = 1;
          turned = 0;
        } else if ((along - turned) * signal.course > 0) turned = along;
        else if (Math.abs(along - turned) > 60) {
          signal.course = -signal.course;
          turned = along;
        }
        ride.classList.toggle("ride--back", signal.course < 0);
        const goal = gsap.utils.clamp(0, travel, scrolled / PACE || 0);
        const before = position < 0 ? goal : position;
        position = before + (goal - before) * (1 - Math.exp(-7 * delta));
        const now = (position - before) / Math.max(delta, 0.001);
        signal.speed += (now - signal.speed) * (1 - Math.exp(-8 * delta));
        signal.x = position;
        const hold = gsap.utils.clamp(0, 1, (scrolled - travel * PACE) / turn);
        signal.hold += (hold - signal.hold) * (1 - Math.exp(-6 * delta));
        if (grabbed === null) signal.drag *= Math.exp(-1.6 * delta);
        track.style.transform = `translate3d(${-position}px,0,0)`;
        // The title belongs to the camera, the next words to the road behind it.
        const parting = gsap.utils.clamp(0, 1, (signal.lens - 0.05) / 0.17);
        opening.style.opacity = String(1 - parting);
        opening.style.visibility = parting < 1 ? "visible" : "hidden";
        opening.style.transform = `translate3d(${-parting * parting * 4}rem,0,0)`;
        // Until then they are there but not seen, so the browser can prepare them.
        track.style.opacity = String(gsap.utils.clamp(0.004, 1, (signal.lens - 0.86) / 0.12));
        track.style.pointerEvents = signal.lens > 0.86 ? "" : "none";

        // The viewfinder takes the picture the bike is heading for.
        const wide = ride.clientWidth;
        const ahead = wide * (width < 1024 ? 0.5 : signal.course > 0 ? 0.58 : 0.42);
        let best = -1;
        let least = wide * 0.36;
        places.forEach((p, i) => {
          const far = Math.abs((p.left + p.right) / 2 - position - ahead);
          if (far < least - 1) {
            least = far;
            best = i;
          }
        });
        // There is nothing to frame before the road can be seen.
        if (signal.lens < 0.86) best = -1;
        signal.framed = best;
        if (best !== frame.at) {
          frame.at = best;
          finder.removeAttribute("data-locked");
          finder.toggleAttribute("data-on", best >= 0);
          if (best >= 0) {
            count.textContent = `${two(best + 1)} / ${two(places.length)}`;
            void finder.offsetWidth;
            finder.setAttribute("data-locked", "");
          }
        }
        if (best >= 0) {
          const p = places[best];
          // Around the print, so nothing lies on the photograph.
          const gap = Math.min(14, wide * 0.025);
          const goalBox = [p.left - gap, p.top - gap, p.right - p.left + gap * 2, p.bottom - p.top + gap * 2];
          const follow = frame.w ? 1 - Math.exp(-9 * delta) : 1;
          (["x", "y", "w", "h"] as const).forEach((k, i) => (frame[k] += (goalBox[i] - frame[k]) * follow));
          finder.style.transform = `translate3d(${frame.x - position}px,${frame.y}px,0)`;
          finder.style.width = `${frame.w}px`;
          finder.style.height = `${frame.h}px`;
        }
      };
      gsap.ticker.add(tick);

      const resize = () => {
        // Phones change height whenever the address bar moves.
        if (window.innerWidth === width && width < 1024) return;
        width = window.innerWidth;
        measure();
      };
      window.addEventListener("resize", resize);

      // Keyboard: the road moves to whatever receives focus.
      const focus = (e: FocusEvent) => {
        const element = e.target as HTMLElement;
        if (!element.matches(":focus-visible")) return;
        const box = element.getBoundingClientRect();
        const wanted = Math.max(0, position) + box.left + box.width / 2 - ride.clientWidth / 2;
        window.scrollTo({ top: trigger.start + lead + gsap.utils.clamp(0, travel, wanted) * PACE });
      };
      track.addEventListener("focusin", focus);

      const giveUp = () => {
        context.revert();
        ScrollTrigger.refresh();
      };
      const offScene = onSceneFailed(giveUp);
      const offRide = onRideFailed(giveUp);

      return () => {
        offScene();
        offRide();
        gsap.ticker.remove(tick);
        observer.disconnect();
        trigger.kill();
        window.removeEventListener("resize", resize);
        track.removeEventListener("focusin", focus);
        handle.removeEventListener("pointerdown", down);
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", up);
        handle.removeEventListener("pointercancel", up);
        ride.classList.remove("ride--live", "ride--back");
        ride.style.removeProperty("--travel");
        track.style.cssText = finder.style.cssText = opening.style.cssText = "";
        sceneSignals.covered = false;
        Object.assign(signal, { lens: 0, x: 0, speed: 0, hold: 0, drag: 0, framed: -1, course: 1 });
      };
    });
    return () => mm.revert();
  }, []);

  // Turning over a photograph leaves the ones on the road untouched.
  const road = useMemo(() => {
    // The road needs the full height of a print on a sharp screen, not more.
    const file = (photo: Shot, width: number) =>
      getImageProps({ src: photo.image, alt: "", width: width / 2, quality: 85 }).props.src;
    const button = (photo: Shot) => (
      <button
        key={photo.image.src}
        type="button"
        aria-haspopup="dialog"
        aria-label={photo.image.alt || "Photograph"}
        data-cursor="Open"
        data-src={file(photo, photo.image.width > photo.image.height * 1.2 ? 1920 : 1200)}
        data-small={file(photo, 1080)}
        className="ride__photo block text-bone"
        style={{ "--ratio": photo.image.width / photo.image.height } as React.CSSProperties}
        onClick={() => {
          setIndex(photos.indexOf(photo));
          sceneSignals.covered = true;
          dialog.current?.showModal();
        }}
      >
        <Image src={photo.image} alt="" sizes="(max-width: 639px) 90vw, 32vw" />
      </button>
    );
    return (
      <div className="ride__track">
        <div className="ride__intro text-bone">
          <p className="max-w-[24ch] font-serif text-[clamp(1.6rem,2.7vw,3.2rem)] leading-[1.16] tracking-[-0.02em]">
            {text}
          </p>
        </div>
        {stretches.map((light, i) => (
          <div
            key={i}
            data-sky={light.skyTop}
            data-low={light.skyLow}
            data-land={light.land}
            data-line={light.line ? "" : undefined}
            className={`ride__light ride__light--${light.ink}`}
          >
            {light.line && (
              <p className="ride__line max-w-none font-serif text-[clamp(1.9rem,min(3.5vw,6.6svh),4.4rem)] leading-[1.04] tracking-[-0.03em]">
                {light.line}
              </p>
            )}
            <div className="ride__photos">
              {light.frames.map(({ shots, width, top }) => (
                <div
                  key={shots[0].image.src}
                  className="ride__place"
                  style={{ "--width": width, "--top": top } as React.CSSProperties}
                >
                  {shots.map(button)}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }, [stretches, photos, text]);

  return (
    <div ref={root} id="road" className="ride">
      <div className="ride__stage">
        {/* The desk, until the real one has loaded. */}
        <picture>
          <source media="(max-aspect-ratio: 11/10)" srcSet="/ride/still-tall.webp" />
          <img src="/ride/still-wide.webp" alt="" loading="lazy" decoding="async" className="ride__still" />
        </picture>
        <h3 className="ride__title font-serif text-[clamp(2.7rem,6.4vw,8rem)] leading-[0.95] tracking-[-0.04em] text-bone">
          <Lines>{title}</Lines>
        </h3>
        {road}
        <div className="finder" aria-hidden="true">
          <i className="finder__corner" />
          <i className="finder__corner" />
          <i className="finder__corner" />
          <i className="finder__corner" />
          <i className="finder__point" />
          <span className="finder__count" />
        </div>
        <div className="ride__bike" data-cursor="Turn" aria-hidden="true" />
      </div>

      <dialog
        ref={dialog}
        className="moment-dialog"
        aria-label="Photograph"
        onClose={() => (sceneSignals.covered = false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") go(1);
          if (e.key === "ArrowLeft") go(-1);
        }}
      >
        <figure className="grid h-full grid-rows-[1fr_auto]">
          <div className="relative min-h-0">
            {shown ? (
              <Image
                key={index}
                src={shown.image}
                alt={shown.image.alt}
                fill
                sizes="100vw"
                quality={85}
                className="moment-dialog__photo object-contain"
              />
            ) : null}
          </div>
          <figcaption
            aria-live="polite"
            className="flex items-center justify-between gap-6 px-[var(--spacing-gutter)] py-4"
          >
            <p className="font-mono text-sm opacity-80">
              {two(index + 1)} / {two(photos.length)}
            </p>
            <div className="flex gap-7">
              <button type="button" className="min-h-11" onClick={() => go(-1)}>
                <span className="line-link">Previous</span>
              </button>
              <button type="button" className="min-h-11" onClick={() => go(1)}>
                <span className="line-link">Next</span>
              </button>
              <button type="button" className="min-h-11" onClick={() => dialog.current?.close()}>
                <span className="line-link">Close</span>
              </button>
            </div>
          </figcaption>
        </figure>
      </dialog>
    </div>
  );
}
