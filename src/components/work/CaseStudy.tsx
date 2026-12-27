import { Photo } from "../ui/Photo";
import { GROUND, type Picture, type ShownProject } from "@/content/types";
import { TransitionLink } from "../ui/TransitionLink";

/** Dark words on a pale ground, pale words on a dark one. */
const isPale = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 128;
};

type Props = { project: ShownProject; previous: ShownProject; next: ShownProject };

/** Renders whatever the project can prove. Missing fields leave no gaps. */
export function CaseStudy({ project, previous, next }: Props) {
  const ground = project.background || GROUND;
  const ink = isPale(ground) ? "text-obsidian" : "text-bone";
  const facts = [
    ["Project", project.category],
    ["Year", project.year],
    ["My contribution", project.contribution],
    ["Technologies", project.technologies.join(", ")],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  return (
    <main id="content" className="relative z-10 bg-obsidian">
      <header className={`relative overflow-clip ${ink}`} style={{ background: ground }}>
        <div className="grid min-h-svh lg:grid-cols-2">
          <div className="shell flex flex-col justify-end pb-10 pt-28 lg:pb-14">
            <h1
              data-split
              className="relative z-10 text-[clamp(2.8rem,8vw,9rem)] font-semibold leading-[0.88] tracking-[-0.055em]"
            >
              {project.title}
            </h1>
            <p data-reveal className="mt-7 max-w-[34ch] text-lead">
              {project.summary}
            </p>
          </div>
          <div className="relative min-h-[60vw] overflow-clip lg:min-h-0">
            <Photo
              src={project.cover}
              alt={project.cover.alt}
              fill
              priority
              quality={85}
              sizes="(max-width: 1023px) 100vw, 50vw"
              className="object-cover"
            />
          </div>
        </div>
      </header>

      <dl className="shell grid gap-x-6 gap-y-7 border-b border-line py-10 sm:grid-cols-2 lg:grid-cols-4">
        {facts.map(([term, value]) => (
          <div key={term}>
            <dt className="text-sm text-ash">{term}</dt>
            <dd className="mt-1.5 max-w-[30ch]">{value}</dd>
          </div>
        ))}
        {project.url ? (
          <div>
            <dt className="text-sm text-ash">Live</dt>
            <dd className="mt-1.5">
              <a href={project.url} target="_blank" rel="noreferrer" className="line-link">
                Visit website
              </a>
            </dd>
          </div>
        ) : null}
      </dl>

      <div className="shell space-y-[14vh] py-[16vh]">
        {project.story.map(({ heading, text, image }) => (
          <section key={heading} className="grid gap-y-6 lg:grid-cols-12 lg:gap-x-6">
            <h2 data-split className="text-title lg:col-span-5">
              {heading}
            </h2>
            <div
              data-reveal
              className="max-w-[50ch] space-y-5 text-lead text-silver lg:col-span-6 lg:col-start-7"
            >
              {text.map((t) => (
                <p key={t}>{t}</p>
              ))}
            </div>
            {image ? <Figure image={image} className="mt-8 lg:col-span-7 lg:col-start-1 lg:mt-14" /> : null}
          </section>
        ))}
        {project.gallery.map(({ image }, i) =>
          image ? <Figure key={i} image={image} className="ml-auto lg:w-[56vw]" /> : null,
        )}
      </div>

      <nav aria-label="More projects" className="grid border-t border-line lg:grid-cols-[1fr_2fr]">
        <TransitionLink
          href={`/work/${previous.slug}`}
          className="shell group flex flex-col justify-between gap-8 py-10 lg:border-r lg:border-line lg:py-14"
        >
          <span className="text-sm text-ash">Previous project</span>
          <span className="text-title text-silver transition-colors duration-300 group-hover:text-bone">
            {previous.title}
          </span>
        </TransitionLink>
        <TransitionLink
          href={`/work/${next.slug}`}
          data-cursor="Next"
          className="shell group flex flex-col justify-between gap-8 border-t border-line py-10 lg:min-h-[52vh] lg:border-t-0 lg:py-14"
        >
          <span className="text-sm text-ash">Next project</span>
          <span className="text-display transition-[translate] duration-700 ease-film group-hover:translate-x-4">
            {next.title}
          </span>
        </TransitionLink>
      </nav>
      <p className="shell border-t border-line py-7">
        <TransitionLink href="/#work" className="inline-block py-2">
          <span className="line-link">All work</span>
        </TransitionLink>
      </p>
    </main>
  );
}

function Figure({ image, className }: { image: Picture; className?: string }) {
  return (
    <div className={`overflow-clip ${className ?? ""}`}>
      <div data-zoom>
        <Photo
          src={image}
          alt={image.alt}
          quality={85}
          sizes="(max-width: 1023px) 92vw, 56vw"
          className="h-auto w-full"
        />
      </div>
    </div>
  );
}
