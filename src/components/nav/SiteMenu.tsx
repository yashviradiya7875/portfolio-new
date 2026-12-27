"use client";

import Image, { type StaticImageData } from "next/image";
import { useEffect, useState, type RefObject } from "react";
import craft from "@/assets/anatomy-open.webp";
import talk from "@/assets/call.webp";
import next from "@/assets/thought-build.webp";
import mind from "@/assets/thought-observe.webp";
import { ACTS, type Act, type Content, type Picture } from "@/content/types";
import { sceneSignals } from "@/scene/signals";
import { Decode } from "../ui/Decode";
import { TransitionLink } from "../ui/TransitionLink";

/** One picture for each destination. Photographs fill the frame, the rest float in it. */
type Preview = { src: StaticImageData | Picture | null; fill?: boolean };
const stills: Partial<Record<Act, Preview>> = {
  mindset: { src: mind },
  craft: { src: craft },
  next: { src: next },
  contact: { src: talk },
};

function LocalTime({ location }: { location: string }) {
  const [now, setNow] = useState("");
  useEffect(() => {
    const clock = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Kolkata",
    });
    const read = () => setNow(clock.format(new Date()));
    read();
    const timer = window.setInterval(read, 10_000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <p>
      {location}
      {now ? <span className="ml-3 tabular-nums text-bone">{now}</span> : null}
    </p>
  );
}

export type MenuDetails = {
  email: string;
  location: string;
  socials: Content["socials"];
  /** Cover of the first project, so the menu follows the work. */
  work: Picture | null;
  world: Picture | null;
};
type Props = {
  menu: RefObject<HTMLDialogElement | null>;
  active: string;
  name: string;
  labels: Content["menu"];
  details: MenuDetails;
};

export function SiteMenu({ menu, active, name, labels, details }: Props) {
  const pictures: Partial<Record<Act, Preview>> = {
    ...stills,
    work: { src: details.work, fill: true },
    world: { src: details.world, fill: true },
  };
  /** Pictures load with the first opening, not with the page. */
  const [opened, setOpened] = useState(false);
  const here = Math.max(
    0,
    ACTS.findIndex((act) => (act.covers as string[]).includes(active)),
  );
  const [pointed, setPointed] = useState<number | null>(null);
  const shown = pointed ?? here;
  const close = () => menu.current?.close();

  useEffect(() => {
    const element = menu.current;
    if (!element) return;
    const onToggle = () => {
      sceneSignals.covered = element.open;
      if (element.open) setOpened(true);
      else setPointed(null);
    };
    element.addEventListener("toggle", onToggle);
    return () => element.removeEventListener("toggle", onToggle);
  }, [menu]);

  return (
    <dialog ref={menu} className="menu" aria-label="Menu">
      <div className="shell flex min-h-full flex-col gap-y-8 py-4 lg:py-6">
        <div className="flex items-center justify-between text-[0.9375rem]">
          <span className="font-medium uppercase tracking-tight">{name}</span>
          <button type="button" onClick={close} className="group -mr-3 flex min-h-11 items-center gap-3 px-3">
            <Decode>Close</Decode>
            <span aria-hidden="true" className="menu__cross" />
          </button>
        </div>

        <div className="grid flex-1 items-center gap-x-[5vw] lg:grid-cols-[minmax(0,1fr)_minmax(0,34vw)]">
          <ul onPointerLeave={() => setPointed(null)} className="menu__list">
            {ACTS.map((item, i) => (
              <li key={item.id} style={{ "--i": i } as React.CSSProperties}>
                <TransitionLink
                  href={`/#${item.id}`}
                  onClick={close}
                  onPointerEnter={() => setPointed(i)}
                  onFocus={() => setPointed(i)}
                  aria-current={i === here && active !== "intro" ? "location" : undefined}
                  data-shown={i === shown}
                  className="menu__link"
                >
                  <Decode>{labels[item.id]}</Decode>
                </TransitionLink>
              </li>
            ))}
          </ul>

          <div aria-hidden="true" className="menu__frame">
            {opened
              ? ACTS.map((item, i) => {
                  const { src, fill } = pictures[item.id]!;
                  return (
                    <div key={item.id} data-shown={i === shown} className="menu__picture">
                      {src ? (
                        <Image
                          src={src}
                          alt=""
                          fill
                          sizes="34vw"
                          className={fill ? "object-cover" : "object-contain p-[2vw]"}
                        />
                      ) : null}
                    </div>
                  );
                })
              : null}
          </div>
        </div>

        <div className="menu__foot flex flex-wrap items-baseline justify-between gap-x-10 gap-y-2 border-t border-line pt-4 text-silver">
          <a href={`mailto:${details.email}`} className="block py-2 text-bone">
            <span className="line-link">{details.email}</span>
          </a>
          <ul className="flex flex-wrap gap-x-6">
            {details.socials.map((s) => (
              <li key={s.href}>
                <a href={s.href} target="_blank" rel="noreferrer" className="block py-2 hover:text-bone">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
          <LocalTime location={details.location} />
        </div>
      </div>
    </dialog>
  );
}
