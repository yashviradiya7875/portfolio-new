import { Photo } from "../ui/Photo";
import type { CSSProperties } from "react";
import { getContent } from "@/content/store";
import { BitField } from "../ui/BitField";
import { ChapterLabel } from "../ui/ChapterLabel";
import { Lines } from "../ui/Lines";

/**
 * Every version is a sheet that lands on the ones before it. Their top edges
 * stay in view, so the last version visibly stands on all the others.
 */
export async function Journey() {
  const { journey, chapters } = await getContent();
  const { milestones } = journey;
  return (
    <section
      id="journey"
      data-chapter="journey"
      aria-labelledby="journey-title"
      className="relative pt-[26vh]"
    >
      <div className="shell">
        <ChapterLabel id="journey" label={chapters.journey} />
        <h2 id="journey-title" data-split className="mt-7 max-w-[13ch] text-display uppercase">
          <Lines>{journey.title}</Lines>
        </h2>
      </div>

      <ol className="versions">
        {milestones.map((m, i) => {
          const last = i === milestones.length - 1;
          const version = (i + 1).toString(2).padStart(3, "0");
          return (
            <li
              key={i}
              data-tone={last ? "light" : Math.min(i, 4)}
              style={{ "--i": i } as CSSProperties}
              className="version"
            >
              <p aria-hidden="true" className="version__edge shell">
                <span className="font-mono">{version}</span>
                <span className="truncate">{m.title}</span>
                <span className="text-right">{m.when}</span>
              </p>
              <div className="version__body shell">
                <div className="flex min-w-0 flex-col justify-between gap-y-6">
                  <p className="version__when" style={{ "--letters": m.when.length } as CSSProperties}>
                    {m.when}
                  </p>
                  <div data-reveal>
                    <h3 className="max-w-[18ch] text-title">{m.title}</h3>
                    <p className="version__soft mt-3">{m.place}</p>
                    <p className="mt-4 max-w-[46ch] leading-relaxed lg:mt-6 lg:text-lead">{m.text}</p>
                  </div>
                </div>
                <div className="version__picture">
                  {m.image ? (
                    <Photo
                      src={m.image}
                      alt={m.image.alt}
                      sizes="(max-width: 1023px) 100vw, 46vw"
                      className="absolute inset-0 size-full object-cover"
                    />
                  ) : (
                    <BitField drawing={m.drawing} dark={last} />
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
