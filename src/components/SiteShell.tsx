import type { ReactNode } from "react";
import { getContent } from "@/content/store";
import { ThoughtformCanvas } from "@/scene/ThoughtformCanvas";
import { SmoothScroll } from "./motion/SmoothScroll";
import { SiteHeader } from "./nav/SiteHeader";
import { Cursor } from "./ui/Cursor";
import { RouteCurtain } from "./ui/RouteCurtain";

/** Everything that surrounds a page of the website. */
export async function SiteShell({ children }: { children: ReactNode }) {
  const { site, search, socials, menu, chapters, shown, world } = await getContent();
  const person = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url: search.url,
    mainEntity: {
      "@type": "Person",
      name: site.name,
      url: search.url,
      jobTitle: site.jobTitle,
      description: search.description,
      email: `mailto:${site.email}`,
      address: site.location,
      alumniOf: { "@type": "CollegeOrUniversity", name: "Government Engineering College, Rajkot" },
      sameAs: socials.map((s) => s.href),
    },
  };
  return (
    <>
      <a
        href="#content"
        className="fixed left-4 top-4 z-[70] -translate-y-24 bg-bone px-5 py-3 text-obsidian focus:translate-y-0"
      >
        Skip to content
      </a>
      <ThoughtformCanvas />
      <SiteHeader
        name={site.name}
        labels={menu}
        chapters={chapters}
        details={{
          email: site.email,
          location: site.location,
          socials,
          work: shown[0]?.cover ?? null,
          world: world.menuImage,
        }}
      />
      {children}
      <div className="grain" aria-hidden="true" />
      <Cursor />
      <RouteCurtain />
      <SmoothScroll />
      {/* "<" is escaped, so no text can close the script. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(person).replace(/</g, "\\u003c") }}
      />
    </>
  );
}
