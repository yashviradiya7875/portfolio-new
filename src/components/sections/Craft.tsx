"use client";

import { useEffect, useRef, useState } from "react";
import { LAYERS, type Content, type Skill } from "@/content/types";
import { sceneSignals } from "@/scene/signals";
import { ChapterLabel } from "../ui/ChapterLabel";
import { Stage } from "../ui/Stage";

/** The addresses stay the same when an act is renamed. */
const ids = ["design", "engineering", "product"];
const tiers: Array<{ weight: Skill["weight"]; key: keyof Content["craft"]["tiers"]; look: string }> = [
  { weight: "3", key: "built", look: "text-title text-bone" },
  {
    weight: "2",
    key: "often",
    look: "text-[clamp(1.2rem,0.9rem+1vw,1.9rem)] leading-tight tracking-[-0.02em] text-silver",
  },
  { weight: "1", key: "supporting", look: "text-base text-silver" },
];

/** Pointing at a skill lights the layer of the screen it works on. */
const light = (item: Skill | null) => {
  sceneSignals.layer = item ? LAYERS.indexOf(item.layer) : -1;
};

/**
 * Three acts scroll past one object. The act in the middle of the screen
 * decides how its layers are arranged. On phones every act has its own stage.
 */
export function Craft({ craft, label }: { craft: Content["craft"]; label: string }) {
  const [active, setActive] = useState(0);
  const acts = useRef<Array<HTMLElement | null>>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActive(acts.current.indexOf(entry.target as HTMLElement));
        }),
      { rootMargin: "-50% 0px -50% 0px" },
    );
    acts.current.forEach((act) => act && observer.observe(act));
    return () => {
      observer.disconnect();
      light(null);
    };
  }, []);

  return (
    <section
      id="craft"
      data-chapter="craft"
      aria-labelledby="craft-title"
      className="shell relative pt-[30vh]"
    >
      <ChapterLabel id="craft" label={label} />
      <h2 id="craft-title" className="mt-7 text-display uppercase">
        <span data-split className="block">
          {craft.title}
        </span>{" "}
        <span data-decode className="block text-silver">
          {craft.second}
        </span>
      </h2>

      <div className="mt-[8vh] lg:grid lg:grid-cols-[54fr_46fr]">
        <Stage name="craft" act={active} className="max-lg:hidden lg:col-start-2 lg:row-start-1">
          <nav
            aria-label="The three acts of the craft"
            className="absolute inset-x-0 bottom-[5vh] flex justify-between gap-4"
          >
            {craft.acts.map((d, i) => (
              <a
                key={ids[i]}
                href={`#craft-${ids[i]}`}
                aria-current={i === active ? "true" : undefined}
                className="craft__act"
              >
                {d.name}
              </a>
            ))}
          </nav>
        </Stage>

        <div className="lg:col-start-1 lg:row-start-1">
          {craft.acts.map((d, i) => (
            <article
              key={ids[i]}
              id={`craft-${ids[i]}`}
              ref={(el) => {
                acts.current[i] = el;
              }}
              className="flex flex-col justify-center py-[7vh] max-lg:min-h-[112svh] lg:min-h-[112svh]"
            >
              <Stage name="craft" act={i} className="lg:hidden" />
              <h3 data-split className="text-display">
                {d.name}
              </h3>
              <p data-reveal className="mt-4 text-lead text-silver">
                {d.text}
              </p>
              <dl className="mt-[5vh]" data-reveal>
                {tiers.map((tier) => (
                  <div
                    key={tier.weight}
                    className="grid gap-x-6 gap-y-2 border-t border-line py-4 lg:grid-cols-[7.5rem_1fr] lg:py-5"
                  >
                    <dt className="label pt-1 text-ash">{craft.tiers[tier.key]}</dt>
                    <dd>
                      <ul className="flex flex-wrap items-baseline gap-x-6 gap-y-1.5">
                        {d.items
                          .filter((item) => item.weight === tier.weight)
                          .map((item) => (
                            <li
                              key={item.name}
                              onPointerEnter={(e) => e.pointerType === "mouse" && light(item)}
                              onPointerLeave={() => light(null)}
                              className={`craft__skill ${tier.look}`}
                            >
                              {item.name}
                            </li>
                          ))}
                      </ul>
                    </dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
