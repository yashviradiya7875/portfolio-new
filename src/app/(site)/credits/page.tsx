import type { Metadata } from "next";
import { TransitionLink } from "@/components/ui/TransitionLink";

export const metadata: Metadata = {
  title: "Credits",
  description: "The makers of the 3D models used on this site.",
  alternates: { canonical: "/credits" },
};

/** The licences of these models ask for the name of the author, the source and a note of the changes. */
const MODELS = [
  {
    use: "The camera on the desk",
    title: "Vintage Leica Camera",
    href: "https://sketchfab.com/3d-models/vintage-leica-camera-f3e28c3d4a3d4e03b3f64c215b5bc145",
    author: "geralt0033",
    profile: "https://sketchfab.com/geralt0033",
  },
  {
    use: "The rider",
    title: "boy sherry arian",
    href: "https://sketchfab.com/3d-models/boy-sherry-arian-ee590dfec61f40f3b2c1ca33819257b0",
    author: "sherry_arian",
    profile: "https://sketchfab.com/sherry_arian",
  },
  {
    use: "The helmet",
    title: "T1 HELMET",
    href: "https://sketchfab.com/3d-models/t1-helmet-dd5bce9ea5ef408e96858fd0e5c93421",
    author: "Netovanniy",
    profile: "https://sketchfab.com/Netovanniy",
  },
];

export default function Credits() {
  return (
    <main id="content" className="shell flex min-h-svh flex-col justify-end pt-[22vh] pb-[10vh]">
      <h1 className="text-display uppercase">Credits</h1>
      <p className="mt-6 max-w-[44ch] text-lead text-silver">
        Three 3D models on this site started with the work of others. Each was adapted for it and is used
        under{" "}
        <a
          className="text-bone underline underline-offset-4"
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noreferrer"
        >
          CC BY 4.0
        </a>
        .
      </p>
      <ul className="mt-14 border-b border-line">
        {MODELS.map((m) => (
          <li key={m.href} className="grid gap-x-8 gap-y-1 border-t border-line py-6 lg:grid-cols-3">
            <p className="text-silver">{m.use}</p>
            <p>
              <a href={m.href} target="_blank" rel="noreferrer" className="inline-block py-1">
                <span className="line-link">{m.title}</span>
              </a>
            </p>
            <p className="text-silver">
              by{" "}
              <a href={m.profile} target="_blank" rel="noreferrer" className="inline-block py-1 text-bone">
                <span className="line-link">{m.author}</span>
              </a>
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-8 max-w-[56ch] text-silver">
        Trees, grass and tarmac along the road, the wood of the desk and the journal, pen, compass and plant
        on it were made from scans by{" "}
        <a
          className="text-bone underline underline-offset-4"
          href="https://polyhaven.com"
          target="_blank"
          rel="noreferrer"
        >
          Poly Haven
        </a>
        , free for everyone under CC0.
      </p>
      <p className="mt-10">
        <TransitionLink href="/" className="inline-block py-2">
          <span className="line-link">Back to the start</span>
        </TransitionLink>
      </p>
    </main>
  );
}
