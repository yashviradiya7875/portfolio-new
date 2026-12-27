import { PageMotion } from "@/components/motion/PageMotion";
import { Preloader } from "@/components/Preloader";
import { Craft } from "@/components/sections/Craft";
import { Experiments } from "@/components/sections/Experiments";
import { FinalScene } from "@/components/sections/FinalScene";
import { Hero } from "@/components/sections/Hero";
import { Journey } from "@/components/sections/Journey";
import { Mindset } from "@/components/sections/Mindset";
import { NextChapter } from "@/components/sections/NextChapter";
import { World } from "@/components/sections/World";
import type { Metadata } from "next";
import { getContent } from "@/content/store";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const { site, craft, chapters } = await getContent();
  return (
    <>
      <Preloader name={site.name} line={site.loader} />
      <main id="content" className="relative z-10">
        <Hero />
        <Mindset />
        <Experiments />
        <Craft craft={craft} label={chapters.craft} />
        <Journey />
        <World />
        <NextChapter />
        <FinalScene />
      </main>
      <PageMotion />
    </>
  );
}
