import type { Content } from "./types";

/**
 * Describes every editable detail once. The admin panel builds its forms from
 * this, and the server checks everything that is saved against it.
 */
type Base = { label: string; hint?: string };
export type Field = Base &
  (
    | { type: "text"; rows?: number; required?: boolean; slug?: boolean }
    | { type: "email" | "url"; required?: boolean }
    /** One text box, an empty line starts a new paragraph. */
    | { type: "paragraphs" }
    /** Separated by commas. */
    | { type: "tags" }
    | { type: "switch" }
    | { type: "color"; optional?: boolean }
    | { type: "range"; min: number; max: number; step: number; ends: [string, string] }
    | { type: "choice"; options: Array<[value: string, label: string]> }
    | { type: "image"; kind: "cover" | "wide" | "photo" | "share"; required?: boolean; noAlt?: boolean }
    | { type: "group"; fields: Fields }
    | {
        type: "list";
        fields: Fields;
        /** What one entry is called. */
        noun: string;
        /** The field that names an entry in the closed list. */
        name: string;
        /** The number of entries belongs to the design. */
        fixed?: number;
        min?: number;
      }
  );
export type Fields = Record<string, Field>;

const text = (
  label: string,
  extra: { hint?: string; rows?: number; required?: boolean; slug?: boolean } = {},
) => ({ type: "text", label, ...extra }) as const satisfies Field;
const headline = (label: string, hint?: string) => text(label, { rows: 2, required: true, hint });
const paragraphs = (label = "Text") =>
  ({
    type: "paragraphs",
    label,
    hint: "Leave an empty line to start a new paragraph.",
  }) as const satisfies Field;

export type Page = { id: string; label: string; about: string; keys: Array<keyof Content> };

export const PAGES: Page[] = [
  {
    id: "projects",
    label: "Projects",
    about: "003 / Selected Works, and the page of every project.",
    keys: ["works", "projects"],
  },
  {
    id: "you",
    label: "You & contact",
    about: "Your name, email and links, wherever they appear.",
    keys: ["site", "socials"],
  },
  {
    id: "opening",
    label: "Opening",
    about: "The first screen and the Mindset chapter.",
    keys: ["hero", "mindset"],
  },
  { id: "craft", label: "The Craft", about: "Your skills, in three acts.", keys: ["craft"] },
  { id: "journey", label: "The Journey", about: "One sheet for every version of you.", keys: ["journey"] },
  { id: "world", label: "My World", about: "Your photographs and the ride.", keys: ["world"] },
  {
    id: "ending",
    label: "Ending",
    about: "What’s next, the final scene and the page for wrong addresses.",
    keys: ["next", "contact", "missing"],
  },
  {
    id: "names",
    label: "Menu names",
    about: "What the chapters are called in the menu and above each section.",
    keys: ["menu", "chapters"],
  },
  {
    id: "search",
    label: "Google & sharing",
    about: "How the site looks in search results and shared links.",
    keys: ["search"],
  },
];

export const schema: Record<keyof Content, Field> = {
  site: {
    type: "group",
    label: "About you",
    fields: {
      name: text("Name", { required: true, hint: "Header, loader, footer and the 3D screen." }),
      role: text("Role", { hint: "In the footer." }),
      jobTitle: text("Job title", { hint: "Only for search engines." }),
      location: text("Location", { hint: "In the menu, next to the local time." }),
      email: { type: "email", label: "Email", required: true },
      loader: text("Line on the loader"),
    },
  },
  socials: {
    type: "list",
    label: "Social links",
    noun: "link",
    name: "label",
    fields: {
      label: text("Name", { required: true }),
      href: { type: "url", label: "Address", required: true },
    },
  },
  search: {
    type: "group",
    label: "Google & sharing",
    fields: {
      title: text("Title", {
        required: true,
        hint: "The blue line in Google and the browser tab. Up to about 60 characters.",
      }),
      description: text("Description", { rows: 3, hint: "Up to about 155 characters." }),
      url: { type: "url", label: "Address of the website", required: true },
      image: {
        type: "image",
        kind: "share",
        label: "Picture for shared links",
        hint: "Cropped to 1200 × 630.",
      },
    },
  },
  menu: {
    type: "group",
    label: "Menu",
    fields: {
      mindset: text("Mindset", { required: true }),
      work: text("Works", { required: true }),
      craft: text("Craft and Journey", { required: true }),
      world: text("World", { required: true }),
      next: text("Next", { required: true }),
      contact: text("Contact", { required: true }),
    },
  },
  chapters: {
    type: "group",
    label: "Chapters",
    fields: {
      intro: text("001", { required: true }),
      mindset: text("002", { required: true }),
      work: text("003", { required: true }),
      craft: text("004", { required: true }),
      journey: text("005", { required: true }),
      world: text("006", { required: true }),
      next: text("007", { required: true }),
      contact: text("008", { required: true }),
    },
  },
  hero: {
    type: "group",
    label: "001 First screen",
    fields: {
      quiet: text("Small line"),
      title: headline(
        "Headline",
        "A new line here is a new line on the page. Short words keep clear of the portrait.",
      ),
      name: text("Introduction, bright part"),
      intro: text("Introduction, the rest", { rows: 2 }),
      link: text("Link"),
    },
  },
  mindset: {
    type: "group",
    label: "002 The Mindset",
    fields: {
      title: headline("Headline"),
      question: text("Large sentence", { rows: 3 }),
      text: paragraphs(),
      statements: {
        type: "list",
        label: "Statements",
        hint: "The drawings beside them are a magnifier, a question mark and changing shapes.",
        noun: "statement",
        name: "act",
        fixed: 3,
        fields: { act: text("First part", { required: true }), rest: text("Second part") },
      },
      finale: text("Last statement", { rows: 2, required: true, hint: "Below the light bulb." }),
    },
  },
  works: {
    type: "group",
    label: "Introduction of the section",
    fields: {
      quiet: text("Headline, quiet part"),
      title: headline("Headline, bright part"),
      text: paragraphs(),
    },
  },
  projects: {
    type: "list",
    label: "Projects",
    hint: "The order here is the order on the page. The cover of the first project is also the picture in the menu.",
    noun: "project",
    name: "title",
    fields: {
      title: text("Name", { required: true }),
      hidden: { type: "switch", label: "Hide from the website" },
      category: text("Category", { hint: "For example: Website / E-commerce" }),
      summary: text("Summary, one sentence", { rows: 2 }),
      cover: {
        type: "image",
        kind: "cover",
        label: "Cover",
        hint: "Square pictures of 1600 px or more look best. Needed before the project appears.",
      },
      background: {
        type: "color",
        optional: true,
        label: "Colour around the cover",
        hint: "Taken from the picture when you upload one.",
      },
      year: text("Year"),
      contribution: text("My contribution"),
      technologies: { type: "tags", label: "Technologies", hint: "Separated by commas." },
      url: { type: "url", label: "Live website" },
      story: {
        type: "list",
        label: "Story",
        hint: "With a story the project gets its own page. Without one its name opens the live website.",
        noun: "part",
        name: "heading",
        fields: {
          heading: text("Heading", { required: true }),
          text: paragraphs(),
          image: { type: "image", kind: "wide", label: "Picture" },
        },
      },
      gallery: {
        type: "list",
        label: "More pictures",
        hint: "At the end of the project page.",
        noun: "picture",
        name: "image",
        fields: { image: { type: "image", kind: "wide", label: "Picture" } },
      },
      slug: text("Address of its page", {
        slug: true,
        hint: "yourwebsite.com/work/… Filled in from the name when empty.",
      }),
    },
  },
  craft: {
    type: "group",
    label: "004 The Craft",
    fields: {
      title: headline("Headline, first line"),
      second: headline("Headline, second line"),
      tiers: {
        type: "group",
        label: "Names of the three levels",
        fields: { built: text("Large"), often: text("Medium"), supporting: text("Small") },
      },
      acts: {
        type: "list",
        label: "Acts",
        noun: "act",
        name: "name",
        fixed: 3,
        fields: {
          name: text("Name", { required: true }),
          text: text("Line below"),
          items: {
            type: "list",
            label: "Skills",
            noun: "skill",
            name: "name",
            fields: {
              name: text("Skill", { required: true }),
              weight: {
                type: "choice",
                label: "Level",
                options: [
                  ["3", "Large"],
                  ["2", "Medium"],
                  ["1", "Small"],
                ],
              },
              layer: {
                type: "choice",
                label: "Lights up this layer of the 3D screen",
                options: [
                  ["idea", "Idea"],
                  ["structure", "Structure"],
                  ["code", "Code"],
                  ["experience", "Experience"],
                ],
              },
            },
          },
        },
      },
    },
  },
  journey: {
    type: "group",
    label: "005 The Journey",
    fields: {
      title: headline("Headline"),
      milestones: {
        type: "list",
        label: "Versions",
        hint: "From the first to the latest. Up to six fit best, because their edges stay on screen.",
        noun: "version",
        name: "title",
        min: 1,
        fields: {
          when: text("When", { required: true, hint: "Keep it short, it is set very large." }),
          title: text("What", { required: true }),
          place: text("Where"),
          text: text("Text", { rows: 3 }),
          drawing: {
            type: "choice",
            label: "Drawing in zeros and ones",
            options: [
              ["signal", "Wave to signal"],
              ["drop", "Drop"],
              ["website", "Website building itself"],
              ["stack", "Three layers"],
              ["studio", "Y in code brackets"],
              ["endless", "Endless loop"],
            ],
          },
          image: { type: "image", kind: "wide", label: "Photo instead of the drawing" },
        },
      },
    },
  },
  world: {
    type: "group",
    label: "006 My World",
    fields: {
      title: headline("Headline"),
      subtitle: text("Line below"),
      open: { type: "image", kind: "wide", required: true, label: "Opening photo, appears out of the code" },
      line: text("Large line", { rows: 2 }),
      text: paragraphs(),
      sky: { type: "image", kind: "wide", required: true, label: "Photo beside the text" },
      rideTitle: headline("The ride, headline"),
      rideText: text("The ride, text", { rows: 2 }),
      lights: {
        type: "list",
        label: "The road",
        hint: "The road passes through several kinds of light, each with its own photographs and sky.",
        noun: "stretch",
        name: "line",
        min: 1,
        fields: {
          line: text("Words before the photographs", { rows: 2, hint: "Can stay empty." }),
          photos: {
            type: "list",
            label: "Photographs",
            noun: "photograph",
            name: "image",
            min: 1,
            fields: {
              image: { type: "image", kind: "photo", required: true, label: "Photograph" },
              stack: { type: "switch", label: "Place it above the next photograph" },
            },
          },
          skyTop: { type: "color", label: "Sky, top" },
          skyLow: { type: "color", label: "Sky, near the horizon" },
          land: { type: "color", label: "Ground" },
          ink: {
            type: "choice",
            label: "Words on this sky",
            options: [
              ["light", "Light"],
              ["dark", "Dark"],
            ],
          },
        },
      },
      farewell: headline("At the sea, headline"),
      farewellText: text("At the sea, one short sentence", { rows: 2 }),
      handle: text("Name of the photography account"),
      href: { type: "url", label: "Address of the account", required: true },
      menuImage: { type: "image", kind: "wide", label: "Picture in the menu", noAlt: true },
    },
  },
  next: {
    type: "group",
    label: "007 What’s Next",
    fields: {
      title: headline("Headline"),
      text: paragraphs(),
      last: text("Bright last line"),
      closing: text("Large closing lines", { rows: 3, hint: "A new line here is a new line on the page." }),
    },
  },
  contact: {
    type: "group",
    label: "008 The Final Scene",
    fields: {
      title: headline("Headline"),
      text: text("Text", { rows: 2 }),
      call: text("Bright line"),
      footer: text("Footer, after your name"),
    },
  },
  missing: {
    type: "group",
    label: "Page for wrong addresses",
    fields: {
      title: headline("Headline"),
      text: text("Text", { rows: 2 }),
      link: text("Link", { required: true }),
    },
  },
};

/** The value of a field nobody has filled in yet. */
export function blank(field: Field): unknown {
  switch (field.type) {
    case "group":
      return Object.fromEntries(Object.entries(field.fields).map(([key, f]) => [key, blank(f)]));
    case "list":
      return Array.from({ length: field.fixed ?? 0 }, () => blankEntry(field.fields));
    case "paragraphs":
    case "tags":
      return [];
    case "switch":
      return false;
    case "range":
      return (field.min + field.max) / 2;
    case "choice":
      return field.options[0][0];
    case "color":
      return field.optional ? "" : "#888888";
    case "image":
      return null;
    default:
      return "";
  }
}
export const blankEntry = (fields: Fields) =>
  blank({ type: "group", label: "", fields }) as Record<string, unknown>;

export const slugify = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

const MEDIA = /^\/media\/[\w-]+\.(webp|jpg)$/;
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const line = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim().slice(0, max) : "";

function webAddress(value: string) {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/**
 * Rebuilds a value from the schema: unknown keys disappear, missing ones get a
 * blank, and nothing but text, numbers and our own media gets through.
 * `problems` collects what the person has to correct.
 */
function clean(field: Field, value: unknown, path: string[], problems: string[]): unknown {
  const where = [...path, field.label].filter(Boolean).join(" › ");
  const need = (empty: boolean) => {
    if (empty && "required" in field && field.required) problems.push(`${where} is empty.`);
  };
  switch (field.type) {
    case "group":
      return Object.fromEntries(
        Object.entries(field.fields).map(([key, f]) => [
          key,
          clean(
            f,
            isObject(value) ? value[key] : undefined,
            field.label ? [...path, field.label] : path,
            problems,
          ),
        ]),
      );
    case "list": {
      let entries = Array.isArray(value) ? value.slice(0, 200) : [];
      if (field.fixed) entries = Array.from({ length: field.fixed }, (_, i) => entries[i]);
      if (field.min && entries.length < field.min)
        problems.push(`${where} needs at least ${field.min} ${field.noun}.`);
      return entries.map((entry, i) =>
        clean(
          { type: "group", label: `${field.noun} ${i + 1}`, fields: field.fields },
          entry,
          [...path, field.label],
          problems,
        ),
      );
    }
    case "text": {
      const result = line(value, 4000);
      need(!result);
      return field.rows ? result : result.replace(/\n+/g, " ");
    }
    case "email": {
      const result = line(value, 200);
      need(!result);
      if (result && !/^[^\s@<>"?&]+@[^\s@<>"?&]+\.[^\s@<>"?&]+$/.test(result))
        problems.push(`${where} is not an email address.`);
      return result;
    }
    case "url": {
      let result = line(value, 1000);
      need(!result);
      if (result && !/^[a-z][a-z\d+.-]*:/i.test(result)) result = `https://${result}`;
      if (result && !webAddress(result))
        problems.push(`${where} has to be a web address, like https://example.com.`);
      return result;
    }
    case "paragraphs":
    case "tags":
      return (Array.isArray(value) ? value : [])
        .slice(0, 60)
        .map((v) => line(v, 4000))
        .filter(Boolean);
    case "switch":
      return value === true;
    case "range":
      return typeof value === "number" && Number.isFinite(value)
        ? Math.min(field.max, Math.max(field.min, value))
        : blank(field);
    case "choice":
      return field.options.some(([option]) => option === value) ? value : blank(field);
    case "color":
      return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : blank(field);
    case "image": {
      const ok =
        isObject(value) &&
        typeof value.src === "string" &&
        MEDIA.test(value.src) &&
        Number(value.width) > 0 &&
        Number(value.height) > 0;
      need(!ok);
      if (!ok) return null;
      return {
        src: value.src,
        width: Math.round(Number(value.width)),
        height: Math.round(Number(value.height)),
        alt: line(value.alt, 400),
      };
    }
  }
}

export function check(input: unknown): { content: Content; problems: string[] } {
  const problems: string[] = [];
  const source = isObject(input) ? input : {};
  const content = Object.fromEntries(
    Object.entries(schema).map(([key, field]) => [key, clean(field, source[key], [], problems)]),
  ) as unknown as Content;
  const taken = new Set<string>();
  content.projects.forEach((project, i) => {
    project.slug = slugify(project.slug || project.title) || `project-${i + 1}`;
    if (taken.has(project.slug))
      problems.push(`Two projects share the address “${project.slug}”. Give one of them another.`);
    taken.add(project.slug);
  });
  return { content, problems };
}
