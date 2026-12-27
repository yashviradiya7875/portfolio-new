import { getContent } from "@/content/store";
import { ChapterLabel } from "../ui/ChapterLabel";
import { Lines } from "../ui/Lines";
import { Stage } from "../ui/Stage";
import { Thought } from "../ui/Thought";

const thoughts = ["observe", "question", "experiment"] as const;

export async function Mindset() {
  const { mindset, chapters } = await getContent();
  return (
    <section
      id="mindset"
      data-chapter="mindset"
      aria-labelledby="mindset-title"
      className="shell relative overflow-x-clip pt-[12vh]"
    >
      <div className="lg:grid lg:grid-cols-[54fr_46fr]">
        <div className="pt-[12vh] lg:col-start-1">
          <ChapterLabel id="mindset" label={chapters.mindset} />
          <h2 id="mindset-title" data-split className="mt-7 max-w-[11ch] text-display uppercase">
            <Lines>{mindset.title}</Lines>
          </h2>
        </div>
        <Stage name="story" className="lg:col-start-2 lg:row-span-2 lg:row-start-1" />

        <div className="mt-[6vh] grid gap-6 pb-[12vh] lg:col-start-1 lg:mt-[14vh] lg:pb-[24vh]">
          <p data-lit className="text-title leading-[1.12] lg:max-w-[17ch]">
            {mindset.question}
          </p>
          <div
            className="mt-[6vh] max-w-[46ch] space-y-5 text-lead text-silver lg:max-w-[min(46ch,92%)]"
            data-reveal
          >
            {mindset.text.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
        </div>
      </div>

      {/* Each statement is acted out beside it. Words and form never share space. */}
      <div className="pb-[22vh] uppercase">
        {mindset.statements.map((s, i) => (
          <div
            key={i}
            className={`grid items-center gap-x-[4vw] max-lg:mb-[14vh] lg:min-h-[96svh] ${
              i % 2 ? "lg:grid-cols-[minmax(0,1fr)_auto] lg:pr-[2.5vw]" : "lg:grid-cols-[auto_minmax(0,1fr)]"
            }`}
          >
            <p
              data-statement
              className="text-[clamp(2.6rem,1rem+5vw,7rem)] leading-[0.94] tracking-[-0.05em] lg:whitespace-nowrap"
            >
              <span data-part className="block font-semibold">
                {s.act}{" "}
              </span>
              <span data-part className="block text-ash">
                {s.rest}
              </span>
            </p>
            <Thought
              name={thoughts[i]}
              className={`h-[46svh] lg:h-[84svh] ${i % 2 ? "lg:order-first" : "lg:mr-[3.5vw]"}`}
            />
          </div>
        ))}
        <Thought name="build" className="h-[44svh] lg:mt-[10vh] lg:h-[52svh]" />
        <p
          data-statement
          data-finale
          className="mt-[5vh] text-colossal font-semibold lg:mx-auto lg:max-w-[8.9em] lg:text-center lg:text-[min(11vw,19svh)]"
        >
          {mindset.finale.split(/\s+/).map((word, i) => (
            <span key={i}>
              <span data-settle className="inline-block">
                {word}
              </span>{" "}
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}
