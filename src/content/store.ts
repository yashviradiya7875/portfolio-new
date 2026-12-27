import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import { check } from "./schema";
import type { Content, ShownProject } from "./types";

/** Server only. Everything the panel can change lives in this folder. */
const ROOT = process.env.CONTENT_DIR
  ? path.resolve(/* turbopackIgnore: true */ process.env.CONTENT_DIR)
  : path.join(/* turbopackIgnore: true */ process.cwd(), "content");
const FILE = path.join(ROOT, "site.json");
export const MEDIA = path.join(ROOT, "media");
/** Login and earlier versions. Never served, never committed. */
export const PRIVATE = path.join(ROOT, "private");
const HISTORY = path.join(PRIVATE, "history");
const KEEP = 30;

const revision = (raw: string) => createHash("sha256").update(raw).digest("hex").slice(0, 16);

export function readContent() {
  const raw = readFileSync(FILE, "utf8");
  return { content: check(JSON.parse(raw)).content, revision: revision(raw) };
}

/** The content of the page being rendered. */
export const getContent = cache((): Content & { shown: ShownProject[]; cases: ShownProject[] } => {
  const { content } = readContent();
  const shown = content.projects.filter((p): p is ShownProject => !p.hidden && Boolean(p.cover && p.title));
  return { ...content, shown, cases: shown.filter((p) => p.story.length > 0) };
});

/** Written beside the target first, so a crash never leaves half a file. */
export async function writeSafely(file: string, data: string) {
  await mkdir(path.dirname(file), { recursive: true });
  const draft = `${file}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(draft, data, { mode: 0o600 });
  await rename(draft, file);
}

export async function writeContent(content: Content) {
  if (existsSync(FILE)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    await writeSafely(path.join(HISTORY, `${stamp}.json`), await readFile(FILE, "utf8"));
    const old = (await listVersions()).slice(KEEP);
    await Promise.all(old.map((name) => unlink(path.join(HISTORY, `${name}.json`)).catch(() => {})));
  }
  const raw = `${JSON.stringify(content, null, 2)}\n`;
  await writeSafely(FILE, raw);
  return revision(raw);
}

/** Newest first. */
export async function listVersions() {
  const names = await readdir(HISTORY).catch(() => [] as string[]);
  return names
    .filter((n) => /^[\dTZ-]+\.json$/.test(n))
    .map((n) => n.slice(0, -5))
    .sort()
    .reverse();
}

export async function readVersion(name: string) {
  if (!/^[\dTZ-]+$/.test(name)) return null;
  const raw = await readFile(path.join(HISTORY, `${name}.json`), "utf8").catch(() => null);
  return raw ? check(JSON.parse(raw)).content : null;
}
