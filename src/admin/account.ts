import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { readStored, writeStored } from "@/content/files";

/**
 * One account. The password is stored as a scrypt hash, the session is a
 * signed cookie. A new password brings a new secret, which signs out every
 * other device. scripts/admin-login.mjs writes the same file.
 */
type Account = { user: string; salt: string; hash: string; secret: string };

const FILE = "private/account.json";
const COOKIE = "admin_session";
const DAYS = 7;
export const SHORTEST = 10;

const derive = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password.normalize("NFKC"),
      Buffer.from(salt, "hex"),
      64,
      { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key)),
    ),
  );
const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);
const sign = (text: string, secret: string) => createHmac("sha256", secret).update(text).digest();

/**
 * Remembered for a few minutes in the cloud, where every reading is counted:
 * knocking on the door must not use up the store. On a disk it is read afresh.
 */
const REMEMBER = process.env.VERCEL || process.env.CONTENT_IN_CLOUD ? 5 * 60_000 : 0;
let remembered: { account: Account | null; until: number } | null = null;

export async function getAccount(): Promise<Account | null> {
  if (remembered && remembered.until > Date.now()) return remembered.account;
  let account: Account | null = null;
  try {
    const stored = await readStored(FILE);
    const { user, salt, hash, secret } = JSON.parse(stored?.data.toString("utf8") ?? "{}");
    if (user && salt && hash && secret) account = { user, salt, hash, secret };
  } catch (error) {
    console.error("The login could not be read:", error);
    return null;
  }
  remembered = { account, until: Date.now() + REMEMBER };
  return account;
}

async function startSession(secret: string) {
  const until = String(Date.now() + DAYS * 86_400_000);
  const https = (await headers()).get("x-forwarded-proto")?.split(",")[0].trim() === "https";
  (await cookies()).set(COOKIE, `${until}.${sign(until, secret).toString("hex")}`, {
    httpOnly: true,
    sameSite: "strict",
    secure: https,
    path: "/admin",
    maxAge: DAYS * 86_400,
  });
}

export async function endSession() {
  (await cookies()).delete({ name: COOKIE, path: "/admin" });
}

/** The signed-in user, or null. Every action and every upload asks this first. */
export async function getUser() {
  const [until, signature] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  if (!until || !signature || !(Number(until) > Date.now())) return null;
  const account = await getAccount();
  if (!account || !same(Buffer.from(signature, "hex"), sign(until, account.secret))) return null;
  return account.user;
}

/*
 * Guessing has to be slow. Addresses can be faked, so the wait counts for
 * everybody: after five wrong tries in a row there is one try per 30 seconds.
 */
let misses = 0;
let lastMiss = 0;
let queue: Promise<unknown> = Promise.resolve();

async function tryPassword(user: string | null, password: string) {
  const wait = misses >= 5 ? lastMiss + 30_000 - Date.now() : 0;
  if (wait > 0) return { error: `Too many tries. Wait ${Math.ceil(wait / 1000)} seconds and try again.` };
  const account = await getAccount();
  if (!account) return { error: "There is no login yet. Run “npm run admin:login” on the server." };
  const right = same(await derive(password.slice(0, 200), account.salt), Buffer.from(account.hash, "hex"));
  const known = user === null || user.trim().toLowerCase() === account.user.toLowerCase();
  if (!right || !known) {
    misses += 1;
    lastMiss = Date.now();
    return { error: "That username or password is not right." };
  }
  misses = 0;
  return { account };
}
/** One at a time, so many requests at once cannot get around the wait. */
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
}

export async function signIn(user: string, password: string): Promise<string | null> {
  const result = await inTurn(() => tryPassword(user, password));
  if (!result.account) return result.error;
  await startSession(result.account.secret);
  return null;
}

export async function changePassword(current: string, user: string, next: string): Promise<string | null> {
  if (!/^[\w.@+-]{3,80}$/.test(user))
    return "The username needs at least 3 letters or numbers, without spaces.";
  if (next && next.length < SHORTEST) return `The new password needs at least ${SHORTEST} characters.`;
  const result = await inTurn(() => tryPassword(null, current));
  if (!result.account)
    return result.error.startsWith("That") ? "The current password is not right." : result.error;
  const salt = randomBytes(16).toString("hex");
  const secret = randomBytes(32).toString("hex");
  const hash = (await derive(next || current, salt)).toString("hex");
  const account: Account = { user, salt, hash, secret };
  await writeStored(FILE, JSON.stringify(account, null, 2));
  remembered = { account, until: Date.now() + REMEMBER };
  await startSession(secret);
  return null;
}
