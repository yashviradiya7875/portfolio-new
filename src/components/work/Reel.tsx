"use client";

import { Photo } from "../ui/Photo";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { GROUND, projectLink, type ShownProject } from "@/content/types";
import { gsap, ScrollTrigger } from "../motion/gsap";
import { Decode } from "../ui/Decode";
import { TransitionLink } from "../ui/TransitionLink";
import { createDigits } from "./digits";

/** Keep in step with the media query of `.reel` in globals.css. */
const PINNED = "(min-width: 1024px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)";
const MOTION = "(prefers-reduced-motion: no-preference)";

type Digits = ReturnType<typeof createDigits>;
export type ReelProject = Pick<
  ShownProject,
  "slug" | "title" | "category" | "year" | "summary" | "technologies" | "url" | "background" | "cover"
> & { hasCase: boolean };

/**
 * Every project by name, and one screen that becomes the one being read.
 * Wide screens: scrolling, pointing or tabbing picks the project. Phones and
 * reduced motion: the same markup as a plain list of pictures.
 */
export function Reel({ projects }: { projects: ReelProject[] }) {
  const track = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLCanvasElement>(null);
  const digits = useRef<Digits | null>(null);
  const shown = useRef(0);
  const [active, setActive] = useState(0);
  const count = projects.length;

  useEffect(() => {
    const root = track.current;
    if (!root) return;
    const figures = [...root.querySelectorAll<HTMLElement>(".reel__picture")];
    const picture = (figure: HTMLElement) => ({
      image: figure.querySelector("img")!,
      ground: figure.style.backgroundColor,
    });
    const mm = gsap.matchMedia();
    mm.add({ pinned: PINNED, motion: MOTION }, (context) => {
      const { pinned, motion } = context.conditions as { pinned: boolean; motion: boolean };
      if (!motion) return;

      if (pinned && screen.current) {
        const player = createDigits(screen.current);
        player.set(picture(figures[shown.current]));
        digits.current = player;
        let last = shown.current;
        const follow = (self: ScrollTrigger) => {
          const index = Math.round(self.progress * (count - 1));
          if (index !== last) setActive((last = index));
        };
        ScrollTrigger.create({
          trigger: root,
          start: "top top",
          end: "bottom bottom",
          onUpdate: follow,
          onRefresh: follow,
        });
        return () => {
          player.stop();
          digits.current = null;
        };
      }

      // A picture arrives as digits and settles once it is well in view.
      const players = new Map<Element, Digits>();
      const prepare = new IntersectionObserver(
        (entries) => {
          for (const { isIntersecting, target } of entries) {
            if (!isIntersecting) continue;
            prepare.unobserve(target);
            // Already on screen: covering it now would only flash.
            if (target.getBoundingClientRect().top < innerHeight * 0.8) continue;
            const canvas = document.createElement("canvas");
            canvas.className = "reel__cover";
            canvas.ariaHidden = "true";
            target.append(canvas);
            players.set(target, createDigits(canvas));
            settle.observe(target);
          }
        },
        { rootMargin: "60% 0px" },
      );
      const settle = new IntersectionObserver(
        (entries) => {
          for (const { isIntersecting, target } of entries) {
            if (!isIntersecting) continue;
            settle.unobserve(target);
            target.querySelector(".reel__cover")?.classList.add("is-open");
            players.get(target)?.show(picture(target as HTMLElement));
          }
        },
        { threshold: 0.3 },
      );
      figures.forEach((figure) => prepare.observe(figure));
      return () => {
        prepare.disconnect();
        settle.disconnect();
        players.forEach((player) => player.stop());
        root.querySelectorAll(".reel__cover").forEach((canvas) => canvas.remove());
      };
    });
    return () => mm.revert();
  }, [count]);

  // Before the browser paints, so the new picture never shows ahead of its digits.
  useLayoutEffect(() => {
    if (shown.current === active) return;
    shown.current = active;
    const figure = track.current?.querySelectorAll<HTMLElement>(".reel__picture")[active];
    const image = figure?.querySelector("img");
    if (figure && image) digits.current?.show({ image, ground: figure.style.backgroundColor });
  }, [active]);

  const look = (e: PointerEvent) => {
    if (e.pointerType === "mouse") digits.current?.look(e.clientX, e.clientY);
  };
  const longest = Math.max(...projects.map((p) => p.title.length));

  return (
    <div ref={track} className="reel" style={{ "--count": count, "--longest": longest } as CSSProperties}>
      <div className="reel__stage">
        <ol className="reel__list">
          {projects.map((project, i) => {
            const link = projectLink(project);
            const outside = link?.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {};
            const title = <Decode active={active === i}>{project.title}</Decode>;
            return (
              <li
                key={project.slug}
                className="reel__item"
                data-active={active === i}
                style={{ "--i": i, "--length": project.title.length } as CSSProperties}
              >
                <div
                  className="reel__picture"
                  style={{ backgroundColor: project.background || GROUND }}
                  onPointerMove={look}
                  onPointerLeave={() => digits.current?.look()}
                >
                  <Photo
                    src={project.cover}
                    alt={project.cover.alt}
                    fill
                    quality={85}
                    sizes="(max-width: 767px) 92vw, 46vw"
                    className="object-contain"
                  />
                  {/* Pointer convenience only. The title is the real, focusable link. */}
                  {link ? (
                    <TransitionLink
                      href={link}
                      {...outside}
                      aria-hidden="true"
                      tabIndex={-1}
                      data-cursor={project.hasCase ? "View" : "Visit"}
                      className="absolute inset-0 z-10"
                    />
                  ) : null}
                </div>
                <h3
                  className="reel__title"
                  onPointerMove={(e) => {
                    if (e.pointerType === "mouse" && (e.movementX || e.movementY)) setActive(i);
                  }}
                  onFocus={() => setActive(i)}
                >
                  {link ? (
                    <TransitionLink href={link} {...outside}>
                      {title}
                    </TransitionLink>
                  ) : (
                    title
                  )}
                </h3>
                <div className="reel__notes">
                  <p className="max-w-[34ch] text-lead">{project.summary}</p>
                  <p className="mt-3 text-sm text-silver">
                    {project.category}
                    {project.year ? `, ${project.year}` : ""}
                  </p>
                  {project.technologies.length ? (
                    <p className="mt-1 text-sm text-silver">{project.technologies.join(", ")}</p>
                  ) : null}
                  {link ? (
                    <p className="mt-4 text-sm font-medium" aria-hidden="true">
                      {project.hasCase ? "View case →" : "Visit website ↗"}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
        <canvas ref={screen} aria-hidden="true" className="reel__screen" />
      </div>
    </div>
  );
}
