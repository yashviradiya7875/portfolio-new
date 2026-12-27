import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { ReactNode } from "react";
import { getContent } from "@/content/store";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const { site, search } = await getContent();
  const images = search.image
    ? [
        {
          url: search.image.src,
          width: search.image.width,
          height: search.image.height,
          alt: search.image.alt,
        },
      ]
    : undefined;
  return {
    metadataBase: new URL(search.url),
    title: { default: search.title, template: `%s — ${site.name}` },
    description: search.description,
    authors: [{ name: site.name, url: search.url }],
    creator: site.name,
    openGraph: {
      type: "website",
      siteName: site.name,
      title: search.title,
      description: search.description,
      locale: "en_IN",
      images,
    },
    twitter: { card: "summary_large_image", title: search.title, description: search.description, images },
  };
}

export const viewport: Viewport = { themeColor: "#080909", colorScheme: "dark" };

/** Shared by the website, see (site)/layout.tsx, and the admin panel. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
