import type { CSSProperties } from "react";
import Image from "next/image";
import monogram from "@/assets/monogram.webp";
import telephone from "@/assets/call.webp";
import { getContent } from "@/content/store";
import { Lines } from "../ui/Lines";
import { Magnetic } from "../ui/Magnetic";
import { TransitionLink } from "../ui/TransitionLink";

export async function FinalScene() {
  const { site, socials, contact } = await getContent();
  return (
    <section
      id="contact"
      data-chapter="contact"
      aria-labelledby="contact-title"
      className="relative overflow-clip"
    >
      <div className="shell relative flex flex-col justify-between pt-[20vh] lg:min-h-svh lg:justify-center lg:gap-[4.5vh] lg:py-[8vh]">
        <h2 id="contact-title" data-split className="relative z-10 max-w-[10.6ch] text-display uppercase">
          <Lines>{contact.title}</Lines>
        </h2>
        {/* The canvas draws a telephone here, see call.ts. On phones it stands between the words. */}
        <div
          data-call
          className="relative -mx-gutter mt-[3svh] h-[52svh] lg:absolute lg:inset-y-0 lg:right-0 lg:mx-0 lg:mt-0 lg:h-svh lg:w-[43.5vw]"
        >
          <Image
            src={telephone}
            alt=""
            sizes="(max-width: 1023px) 100vw, 44vw"
            className="thoughtform-poster inset-0 size-full object-contain"
          />
        </div>

        {/* Everything to read stays left of the telephone. */}
        <div className="relative z-10 mt-4 grid gap-y-8 pb-[9vh] lg:mt-0 lg:max-w-[52%] lg:gap-y-6 lg:pb-0">
          <div data-reveal className="max-w-[40ch] text-lead text-silver">
            <p>{contact.text}</p>
            <p className="mt-3 text-bone">{contact.call}</p>
          </div>
          <div data-reveal>
            <Magnetic>
              <a
                data-call-address
                href={`mailto:${site.email}`}
                className="block py-2 text-[clamp(1.3rem,2.7vw,3rem)] leading-tight tracking-[-0.03em]"
              >
                <span className="line-link">{site.email}</span>
              </a>
            </Magnetic>
            <ul className="mt-3 flex flex-wrap gap-x-5 sm:gap-x-7">
              {socials.map((s) => (
                <li key={s.label}>
                  <a href={s.href} target="_blank" rel="noreferrer" className="block py-2.5">
                    <span className="line-link">{s.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <footer data-clear className="shell relative pb-7">
        <p
          data-split
          style={{ "--letters": Math.max(8, site.name.length) } as CSSProperties}
          className="-ml-[0.04em] whitespace-nowrap text-[calc(172vw/var(--letters))] lg:text-[min(180vw/var(--letters),21rem)] font-semibold uppercase leading-[0.86] tracking-[-0.06em]"
        >
          {site.name}
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-10 gap-y-3 border-t border-line pt-5 text-sm text-ash">
          <p className="flex items-center gap-3 text-silver">
            <Image src={monogram} alt="" className="size-7" />
            {site.role}
          </p>
          <div className="flex flex-wrap items-center gap-x-6">
            <p>
              © {new Date().getFullYear()} {site.name}. {contact.footer}
            </p>
            {/* The licences of the 3D models ask for this page. */}
            <TransitionLink href="/credits" className="inline-block py-2">
              <span className="line-link">Credits</span>
            </TransitionLink>
          </div>
        </div>
      </footer>
    </section>
  );
}
