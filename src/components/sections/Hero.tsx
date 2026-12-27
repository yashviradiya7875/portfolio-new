import { getContent } from "@/content/store";
import { Lines } from "../ui/Lines";
import { Poster } from "../ui/Poster";
import { Magnetic } from "../ui/Magnetic";

export async function Hero() {
  const { hero, site } = await getContent();
  return (
    <section
      id="intro"
      data-chapter="intro"
      aria-labelledby="hero-title"
      className="relative flex min-h-svh flex-col justify-end overflow-clip"
    >
      <Poster name={site.name} className="left-1/2 top-0 h-lvh w-auto -translate-x-1/2" />

      {/* On phones the shirt fades out before the words begin. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 top-[51svh] bg-[linear-gradient(transparent,var(--color-obsidian)_8svh)] lg:hidden"
      />
      <div className="shell relative pb-8 pt-[57svh] lg:flex lg:items-end lg:justify-between lg:gap-12 lg:pb-[7svh] lg:pt-28">
        <h1 id="hero-title">
          <span data-split="hero" className="mb-[0.9em] block text-lead text-silver">
            {hero.quiet}
          </span>{" "}
          <span
            data-split="hero"
            className="-ml-[0.05em] block text-[13.4vw] font-semibold uppercase leading-[0.86] tracking-[-0.055em] lg:text-[min(8vw,17svh)]"
          >
            <Lines>{hero.title}</Lines>
          </span>
        </h1>

        <div data-reveal="hero" className="mt-7 lg:mt-0 lg:w-[19rem] lg:shrink-0">
          <p className="max-w-[36ch] leading-relaxed text-silver">
            <span className="text-bone">{hero.name}</span> {hero.intro}
          </p>
          <Magnetic>
            <a href="#mindset" className="mt-5 inline-block py-3">
              <span className="line-link">{hero.link}</span>
            </a>
          </Magnetic>
        </div>
      </div>
    </section>
  );
}
