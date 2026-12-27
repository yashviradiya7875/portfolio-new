import { createHash } from "node:crypto";
import { cache } from "react";
import { listStored, readStored, removeStored, type Stored, writeStored } from "./files";
import { check } from "./schema";
import type { Content, ShownProject } from "./types";

/** Server only. Reads and writes everything the panel can change. */
const FILE = "site.json";
/** Earlier versions. "private" is never served and never committed. */
const HISTORY = "private/history";
const KEEP = 30;

const revision = (raw: string | Buffer) => createHash("sha256").update(raw).digest("hex").slice(0, 16);

export async function readContent() {
  const stored = await readStored(FILE);
  if (!stored) throw new Error("content/site.json is missing.");
  return {
    content: check(JSON.parse(stored.data.toString("utf8"))).content,
    revision: revision(stored.data),
    stored,
  };
}

/** The content of the page being rendered. */
export const getContent = cache(
  async (): Promise<Content & { shown: ShownProject[]; cases: ShownProject[] }> => {
    const { content } = await readContent();
    const shown = content.projects.filter((p): p is ShownProject => !p.hidden && Boolean(p.cover && p.title));
    // Vercel knows the address of the website, also after a domain is added.
    const address = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    const search = address ? { ...content.search, url: `https://${address}` } : content.search;
    return { ...content, search, shown, cases: shown.filter((p) => p.story.length > 0) };
  },
);

/** `before` is what is being replaced. It stays available as an earlier version. */
export async function writeContent(content: Content, before: Stored) {
  const raw = `${JSON.stringify(content, null, 2)}\n`;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await writeStored(`${HISTORY}/${stamp}.json`, before.data);
  await writeStored(FILE, raw, before);
  const all = await listVersions();
  await removeStored(all.slice(KEEP).map((name) => `${HISTORY}/${name}.json`)).catch(() => {});
  return { revision: revision(raw), versions: all.slice(0, KEEP) };
}

/** Newest first. */
export async function listVersions() {
  return (await listStored(HISTORY))
    .filter((n) => /^[\dTZ-]+\.json$/.test(n))
    .map((n) => n.slice(0, -5))
    .sort()
    .reverse();
}

export async function readVersion(name: string) {
  if (!/^[\dTZ-]+$/.test(name)) return null;
  const stored = await readStored(`${HISTORY}/${name}.json`);
  return stored ? check(JSON.parse(stored.data.toString("utf8"))).content : null;
}
