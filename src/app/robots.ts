import type { MetadataRoute } from "next";
import { getContent } from "@/content/store";

export default async function robots(): Promise<MetadataRoute.Robots> {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/admin" },
    sitemap: new URL("/sitemap.xml", (await getContent()).search.url).href,
  };
}
