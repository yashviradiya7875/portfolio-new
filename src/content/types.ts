import type { Drawing } from "@/components/ui/BitField";

/** The shape of content/site.json. The admin panel edits it, see schema.ts. */
export type Picture = {
  src: string;
  width: number;
  height: number;
  alt: string;
};

export type Project = {
  title: string;
  /** The address of its page: /work/<slug>. */
  slug: string;
  hidden: boolean;
  category: string;
  summary: string;
  cover: Picture | null;
  /** Fills the space around the cover. */
  background: string;
  year: string;
  contribution: string;
  technologies: string[];
  url: string;
  /** With a story the project gets its own page. Without one it links to `url`. */
  story: Array<{ heading: string; text: string[]; image: Picture | null }>;
  gallery: Array<{ image: Picture | null }>;
};
/** A project that is complete enough to be on the site. */
export type ShownProject = Project & { cover: Picture };

export const LAYERS = ["idea", "structure", "code", "experience"] as const;
export type Skill = { name: string; weight: "1" | "2" | "3"; layer: (typeof LAYERS)[number] };

export type Milestone = {
  when: string;
  title: string;
  place: string;
  text: string;
  /** Shown when there is no image. */
  drawing: Drawing;
  image: Picture | null;
};

export type Photo = {
  image: Picture | null;
  /** Shares its place on the road with the next photograph, one above the other. */
  stack: boolean;
};

export type Light = {
  line: string;
  photos: Photo[];
  skyTop: string;
  skyLow: string;
  land: string;
  ink: "light" | "dark";
};

export type ChapterId = "intro" | "mindset" | "work" | "craft" | "journey" | "world" | "next" | "contact";
export type Act = "mindset" | "work" | "craft" | "world" | "next" | "contact";

export type Content = {
  site: { name: string; role: string; jobTitle: string; location: string; email: string; loader: string };
  socials: Array<{ label: string; href: string }>;
  search: { title: string; description: string; url: string; image: Picture | null };
  menu: Record<Act, string>;
  chapters: Record<ChapterId, string>;
  hero: { quiet: string; title: string; name: string; intro: string; link: string };
  mindset: {
    title: string;
    question: string;
    text: string[];
    statements: Array<{ act: string; rest: string }>;
    finale: string;
  };
  works: { quiet: string; title: string; text: string[] };
  projects: Project[];
  craft: {
    title: string;
    second: string;
    tiers: { built: string; often: string; supporting: string };
    acts: Array<{ name: string; text: string; items: Skill[] }>;
  };
  journey: { title: string; milestones: Milestone[] };
  world: {
    title: string;
    subtitle: string;
    open: Picture | null;
    line: string;
    text: string[];
    sky: Picture | null;
    rideTitle: string;
    rideText: string;
    lights: Light[];
    farewell: string;
    farewellText: string;
    handle: string;
    href: string;
    menuImage: Picture | null;
  };
  next: { title: string; text: string[]; last: string; closing: string };
  contact: { title: string; text: string; call: string; footer: string };
  missing: { title: string; text: string; link: string };
};

/** The order of the story. Numbers and addresses are part of the design. */
export const CHAPTERS: Array<{ id: ChapterId; number: string }> = [
  { id: "intro", number: "001" },
  { id: "mindset", number: "002" },
  { id: "work", number: "003" },
  { id: "craft", number: "004" },
  { id: "journey", number: "005" },
  { id: "world", number: "006" },
  { id: "next", number: "007" },
  { id: "contact", number: "008" },
];

/** The acts in the menu. `covers` lists every chapter an act contains. */
export const ACTS: Array<{ id: Act; covers: ChapterId[] }> = [
  { id: "mindset", covers: ["mindset"] },
  { id: "work", covers: ["work"] },
  { id: "craft", covers: ["craft", "journey"] },
  { id: "world", covers: ["world"] },
  { id: "next", covers: ["next"] },
  { id: "contact", covers: ["contact"] },
];

/** Behind a cover when its project has no background colour. */
export const GROUND = "#111313";

export function projectLink(p: { slug: string; url: string; hasCase: boolean }) {
  return p.hasCase ? `/work/${p.slug}` : p.url;
}
