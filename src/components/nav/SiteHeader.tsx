"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import monogram from "@/assets/monogram.webp";
import { ACTS, CHAPTERS, type Content } from "@/content/types";
import { Decode } from "../ui/Decode";
import { TransitionLink } from "../ui/TransitionLink";
import { SiteMenu, type MenuDetails } from "./SiteMenu";

/** Tracks scroll progress and which chapter holds the middle of the screen. */
function useChapter(pathname: string) {
  const bar = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState<string>("intro");
  const [away, setAway] = useState(false);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    let frame = 0;
    let last = window.scrollY;
    const read = () => {
      frame = 0;
      const y = window.scrollY;
      if (Math.abs(y - last) > 6 || y < 80) {
        setAway(y > last && y > window.innerHeight * 0.4);
        last = y;
      }
      setCompact(y > 80);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      if (bar.current) bar.current.style.transform = `scaleX(${progress})`;
      let current = "intro";
      document.querySelectorAll<HTMLElement>("[data-chapter]").forEach((s) => {
        if (s.getBoundingClientRect().top < window.innerHeight * 0.5) current = s.dataset.chapter!;
      });
      setActive(current);
    };
    const request = () => {
      frame ||= requestAnimationFrame(read);
    };
    request();
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", request);
    };
  }, [pathname]);

  return { bar, active, away, compact };
}

/**
 * At the top of a page: a wide, open bar. While reading: a capsule that knows
 * the chapter and how far the story has come. Pointing at it, or reaching it
 * with the keyboard, opens the full navigation again.
 */
type Props = {
  name: string;
  labels: Content["menu"];
  chapters: Content["chapters"];
  details: MenuDetails;
};

export function SiteHeader({ name, labels, chapters, details }: Props) {
  const pathname = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const { bar, active, away, compact } = useChapter(pathname);
  const home = pathname === "/";
  const chapter = CHAPTERS.find((c) => c.id === (home ? active : "work"))!;

  return (
    <>
      <header data-away={away} data-compact={compact} data-home={home} className="site-header">
        <div className="site-header__bar">
          <TransitionLink href="/" aria-label={`${name}, home`} className="site-header__brand">
            <span className="site-header__name">{name}</span>
            <Image src={monogram} alt="" className="site-header__mark" />
          </TransitionLink>

          <div className="site-header__middle">
            <nav aria-label="Main" className="site-header__nav">
              {ACTS.filter((act) => act.id !== "contact").map((item) => (
                <TransitionLink
                  key={item.id}
                  href={`/#${item.id}`}
                  aria-current={home && (item.covers as string[]).includes(active) ? "location" : undefined}
                  className="site-header__link"
                >
                  <Decode>{labels[item.id]}</Decode>
                </TransitionLink>
              ))}
            </nav>
            <p aria-hidden="true" className="site-header__chapter">
              <span className="font-mono text-[0.75rem] text-silver">{chapter.number}</span>
              <Decode>{chapters[chapter.id]}</Decode>
            </p>
          </div>

          <TransitionLink href="/#contact" className="site-header__talk">
            <span className="line-link">{labels.contact}</span>
          </TransitionLink>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => menu.current?.showModal()}
            className="site-header__menu"
          >
            <Decode>Menu</Decode>
            <span aria-hidden="true" className="site-header__lines" />
          </button>
          <span aria-hidden="true" className="site-header__track">
            <span ref={bar} />
          </span>
        </div>
      </header>
      <SiteMenu menu={menu} active={home ? active : "work"} name={name} labels={labels} details={details} />
    </>
  );
}
