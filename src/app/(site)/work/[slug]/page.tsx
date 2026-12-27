import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageMotion } from "@/components/motion/PageMotion";
import { CaseStudy } from "@/components/work/CaseStudy";
import { getContent } from "@/content/store";

type Props = { params: Promise<{ slug: string }> };

/** New projects from the admin panel get their page on the first visit. */
export async function generateStaticParams() {
  return (await getContent()).cases.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { cases, site } = await getContent();
  const project = cases.find((p) => p.slug === slug);
  if (!project) return {};
  const url = `/work/${project.slug}`;
  const { src, width, height, alt } = project.cover;
  const images = [{ url: src, width, height, alt }];
  return {
    title: project.title,
    description: project.summary,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      url,
      siteName: site.name,
      title: project.title,
      description: project.summary,
      images,
    },
    twitter: { card: "summary_large_image", title: project.title, description: project.summary, images },
  };
}

export default async function WorkPage({ params }: Props) {
  const { slug } = await params;
  const { cases } = await getContent();
  const i = cases.findIndex((p) => p.slug === slug);
  if (i < 0) notFound();
  const at = (n: number) => cases[(n + cases.length) % cases.length];
  return (
    <>
      <CaseStudy project={cases[i]} previous={at(i - 1)} next={at(i + 1)} />
      <PageMotion key={slug} />
    </>
  );
}
