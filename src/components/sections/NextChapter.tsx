import Image from "next/image";
import profile from "@/assets/portrait-edge.webp";
import { getContent } from "@/content/store";
import { Lines } from "../ui/Lines";
import { ChapterLabel } from "../ui/ChapterLabel";

export async function NextChapter() {
  const { next, chapters } = await getContent();
  return (
    <section id="next" data-chapter="next" aria-labelledby="next-title" className="shell relative pt-[34vh]">
      <ChapterLabel id="next" label={chapters.next} />
      <h2 id="next-title" data-split className="mt-7 max-w-[8ch] text-display uppercase">
        <Lines>{next.title}</Lines>
      </h2>
      {/* Phones: a place between the words. The canvas draws the profile there. */}
      <div data-figure className="relative -mx-gutter mt-[5svh] h-[min(62svh,112vw)] lg:hidden">
        <Image
          src={profile}
          alt=""
          sizes="(max-width: 1023px) 100vw, 1px"
          className="thoughtform-poster inset-0 size-full object-contain"
        />
      </div>
      <div
        data-reveal
        className="mt-[9vh] max-w-[44ch] space-y-5 text-lead text-silver lg:max-w-[min(44ch,43%)]"
      >
        {next.text.map((t) => (
          <p key={t}>{t}</p>
        ))}
        <p className="text-bone">{next.last}</p>
      </div>
      <p
        data-lit
        data-clear
        className="mt-[34vh] pb-[24vh] text-[clamp(2rem,6.6vw,8.5rem)] font-semibold leading-[1] tracking-[-0.05em] uppercase"
      >
        <Lines>{next.closing}</Lines>
      </p>
    </section>
  );
}
