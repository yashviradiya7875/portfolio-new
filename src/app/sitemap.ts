import type { MetadataRoute } from "next";
import { getContent } from "@/content/store";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { search, cases } = await getContent();
  return [
    { url: search.url, priority: 1 },
    ...cases.map((p) => ({ url: new URL(`/work/${p.slug}`, search.url).href, priority: 0.7 })),
    { url: new URL("/credits", search.url).href, priority: 0.1 },
  ];
}
