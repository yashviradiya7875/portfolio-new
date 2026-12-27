import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Read while running, so they have to travel with the server code.
  outputFileTracingIncludes: { "/**": ["./content/site.json"], "/media/*": ["./content/media/*"] },
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [75, 85],
  },
  async headers() {
    const kept = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }];
    return [
      // Models and textures: a returning visitor does not download them again.
      { source: "/ride/:path*", headers: kept },
      { source: "/portrait/:path*", headers: kept },
      { source: "/scene/:path*", headers: kept },
      {
        source: "/admin/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
  // The previous static site lived at these paths. Keep inbound links working.
  async redirects() {
    return [
      { source: "/index.html", destination: "/", permanent: true },
      { source: "/portfolio.html", destination: "/#work", permanent: true },
      { source: "/service.html", destination: "/#craft", permanent: true },
      { source: "/contact.html", destination: "/#contact", permanent: true },
    ];
  },
};

export default config;
