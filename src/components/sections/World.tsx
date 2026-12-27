import localFont from "next/font/local";
import Image from "next/image";
import { getContent } from "@/content/store";
import { ChapterLabel } from "../ui/ChapterLabel";
import { Lines } from "../ui/Lines";
import { CodeVeil } from "../world/CodeVeil";
import { Evening } from "../world/Evening";
import { Ride } from "../world/Ride";

// Only this chapter speaks in a serif, and it is far down the page.
const serif = localFont({
  src: "../../../node_modules/geist/dist/fonts/geist-serif/GeistSerif-Regular.woff2",
  variable: "--font-geist-serif",
  weight: "400",
  preload: false,
  display: "swap",
});

export async function World() {
  const { world, chapters } = await getContent();
  return (
    <section
      id="world"
      data-chapter="world"
      aria-labelledby="world-title"
      className={`world relative ${serif.variable}`}
    >
      {/* The code gives way to the place it was describing. */}
      <div data-threshold className="threshold">
        <div className="sticky top-0 h-svh overflow-clip bg-obsidian">
          {world.open ? (
            <Image
              src={world.open}
              alt={world.open.alt}
              fill
              sizes="(max-width: 1023px) 170vw, 100vw"
              className="object-cover object-[58%_30%] lg:object-[50%_53%]"
            />
          ) : null}
          {/* A wide screen shows the person instead of the sky, so the words need some shade. */}
          <div className="world__shade absolute inset-0 max-lg:hidden" />
          <CodeVeil focus={[0.52, 0.72]} />
          <div className="shell absolute inset-x-0 top-[11svh] text-bone mix-blend-difference lg:top-[9svh] lg:mix-blend-normal">
            <h2
              id="world-title"
              className="font-serif text-[clamp(3.2rem,10.4vw,12.5rem)] leading-[0.88] tracking-[-0.045em]"
            >
              <Lines>{world.title}</Lines>
            </h2>
            <p className="mt-4 text-lead lg:ml-[0.4vw] lg:mt-9">{world.subtitle}</p>
          </div>
        </div>
      </div>

      {/* The page takes the colour of the sky in the photograph. */}
      <div className="world__sky relative overflow-clip">
        <div className="grid lg:min-h-[118svh] lg:grid-cols-12">
          <div className="shell relative z-10 pb-6 pt-[16svh] lg:col-span-6 lg:col-start-7 lg:row-start-1 lg:self-center lg:py-[16svh] lg:pl-0">
            <ChapterLabel id="world" label={chapters.world} />
            <p
              data-split
              className="mt-7 font-serif text-[clamp(2.5rem,5.9vw,7rem)] leading-[0.98] tracking-[-0.035em]"
            >
              <Lines>{world.line}</Lines>
            </p>
            <div data-reveal className="mt-8 max-w-[42ch] space-y-4 text-lead">
              {world.text.map((t) => (
                <p key={t}>{t}</p>
              ))}
            </div>
          </div>
          <div className="world__sky-photo relative aspect-[3/4] lg:col-span-7 lg:col-start-1 lg:row-start-1 lg:aspect-auto">
            {world.sky ? (
              <Image
                src={world.sky}
                alt={world.sky.alt}
                fill
                sizes="(max-width: 1023px) 100vw, 60vw"
                className="object-cover object-[50%_80%]"
              />
            ) : null}
          </div>
        </div>
      </div>

      <Ride title={world.rideTitle} text={world.rideText} lights={world.lights} />

      {/* The road ends at the sea. */}
      <Evening>
        <div className="evening__words">
          <p
            data-split
            className="font-serif text-[clamp(3.4rem,min(9.2vw,17svh),11.5rem)] leading-[0.95] tracking-[-0.045em]"
          >
            <Lines>{world.farewell}</Lines>
          </p>
          <p data-reveal className="mt-[2.4svh] text-lead">
            {world.farewellText}
          </p>
        </div>
        <a href={world.href} target="_blank" rel="noreferrer" className="evening__more py-2">
          <span className="line-link font-serif text-[clamp(1.4rem,1.9vw,2.3rem)] leading-[1.25] [font-kerning:none]">
            {world.handle}
          </span>
        </a>
      </Evening>
    </section>
  );
}
