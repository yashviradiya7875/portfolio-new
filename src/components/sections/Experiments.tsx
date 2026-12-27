import { getContent } from "@/content/store";
import { ChapterLabel } from "../ui/ChapterLabel";
import { Reel } from "../work/Reel";

export async function Experiments() {
  const { works, shown, chapters } = await getContent();
  return (
    <section id="work" data-chapter="work" aria-labelledby="work-title" className="relative pt-[22vh]">
      <div className="shell grid gap-y-10 pb-[12vh] lg:grid-cols-12 lg:pb-[6vh]">
        <div className="lg:col-span-9">
          <ChapterLabel id="work" label={chapters.work} />
          <h2 id="work-title" data-split className="mt-7 text-display uppercase">
            <span className="text-ash">{works.quiet}</span> <br />
            {works.title}
          </h2>
        </div>
        <div
          data-reveal
          className="max-w-[46ch] space-y-4 text-lead text-silver lg:col-span-5 lg:col-start-7"
        >
          {works.text.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
      </div>
      {shown.length ? (
        <Reel
          projects={shown.map((p) => ({
            slug: p.slug,
            title: p.title,
            category: p.category,
            year: p.year,
            summary: p.summary,
            technologies: p.technologies,
            url: p.url,
            background: p.background,
            cover: p.cover,
            hasCase: p.story.length > 0,
          }))}
        />
      ) : null}
    </section>
  );
}
