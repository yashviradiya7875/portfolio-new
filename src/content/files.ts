import { BlobPreconditionFailedError, del, get, list, put } from "@vercel/blob";
import { randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Server only. Where the panel keeps its files: a folder on the disk, or on
 * Vercel, which has no lasting disk, a private Blob store. Names are the same
 * in both, for example "media/door.webp".
 */
const ROOT = process.env.CONTENT_DIR
  ? path.resolve(/* turbopackIgnore: true */ process.env.CONTENT_DIR)
  : path.join(/* turbopackIgnore: true */ process.cwd(), "content");
/** Only there. A key on your own computer must not make localhost edit the live website. */
const CLOUD =
  Boolean(process.env.VERCEL || process.env.CONTENT_IN_CLOUD) &&
  Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
const access = "private" as const;

export type Stored = { data: Buffer; tag?: string };
/** Somebody else has changed the file since it was read. */
export class Outdated extends Error {}

const onDisk = (name: string) => path.join(/* turbopackIgnore: true */ ROOT, name);
const missing = (error: unknown) => (error as NodeJS.ErrnoException).code === "ENOENT";

async function fromDisk(name: string): Promise<Stored | null> {
  try {
    return { data: await readFile(onDisk(name)) };
  } catch (error) {
    if (missing(error)) return null;
    throw error;
  }
}

/**
 * In the cloud, files that were never changed there come from the project
 * itself. A store that does not answer is an error, never old content.
 */
export async function readStored(name: string): Promise<Stored | null> {
  // A picture never changes, so the copy that came with the project will do.
  const own = name.startsWith("media/") ? await fromDisk(name) : null;
  if (own) return own;
  if (CLOUD) {
    const found = await get(name, { access, useCache: false });
    if (found?.statusCode === 200)
      return { data: Buffer.from(await new Response(found.stream).arrayBuffer()), tag: found.blob.etag };
  }
  return fromDisk(name);
}

/** With `known`, only writes if the file is still the one that was read. */
export async function writeStored(name: string, data: string | Buffer, known?: Stored) {
  if (CLOUD) {
    try {
      await put(name, data, {
        access,
        addRandomSuffix: false,
        ...(known?.tag ? { ifMatch: known.tag } : { allowOverwrite: !known }),
      });
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) throw new Outdated();
      throw error;
    }
    return;
  }
  // Written beside the target first, so a crash never leaves half a file.
  const file = onDisk(name);
  await mkdir(path.dirname(file), { recursive: true });
  const draft = `${file}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(draft, data, { mode: name.startsWith("private/") ? 0o600 : 0o644 });
  await rename(draft, file);
}

/** Names inside a folder, without the folder. */
export async function listStored(folder: string) {
  const names = await readdir(onDisk(folder)).catch(() => [] as string[]);
  if (!CLOUD) return names;
  const { blobs } = await list({ prefix: `${folder}/`, limit: 1000 });
  return [...new Set([...names, ...blobs.map((b) => b.pathname.slice(folder.length + 1))])];
}

export async function removeStored(names: string[]) {
  if (!names.length) return;
  if (CLOUD) await del(names);
  else await Promise.all(names.map((name) => unlink(onDisk(name)).catch(() => {})));
}
