import type { MetadataRoute } from "next";
import { getContent } from "@/content/store";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/admin" },
    sitemap: new URL("/sitemap.xml", getContent().search.url).href,
  };
}
