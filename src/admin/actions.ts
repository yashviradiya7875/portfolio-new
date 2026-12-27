"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { check } from "@/content/schema";
import { listVersions, readContent, readVersion, writeContent } from "@/content/store";
import type { Content } from "@/content/types";
import { changePassword, endSession, getUser, signIn } from "./account";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");
const SIGNED_OUT =
  "You are signed out. Sign in again in another tab, then save here. Your changes are still on this page.";

export async function login(_: string | null, form: FormData) {
  const error = await signIn(text(form, "user"), text(form, "password"));
  if (error) return error;
  redirect("/admin");
}

export async function logout() {
  await endSession();
  redirect("/admin");
}

export type Saved =
  { ok: true; content: Content; revision: string; versions: string[] } | { ok: false; problems: string[] };

let writing: Promise<unknown> = Promise.resolve();

export async function save(input: unknown, revision: string): Promise<Saved> {
  if (!(await getUser())) return { ok: false, problems: [SIGNED_OUT] };
  const { content, problems } = check(input);
  if (problems.length) return { ok: false, problems };
  const job = writing.then(async (): Promise<Saved> => {
    if (readContent().revision !== revision)
      return {
        ok: false,
        problems: ["The content was changed in another window. Reload this page to get the latest version."],
      };
    const saved = await writeContent(content);
    return { ok: true, content, revision: saved, versions: await listVersions() };
  });
  writing = job.catch(() => {});
  try {
    const result = await job;
    // Every page is rendered again on its next visit.
    if (result.ok) {
      revalidatePath("/", "layout");
      revalidatePath("/sitemap.xml");
      revalidatePath("/robots.txt");
    }
    return result;
  } catch (error) {
    console.error("Saving failed:", error);
    return { ok: false, problems: ["The server could not write the file. Is the content folder writable?"] };
  }
}

/** Hands back an earlier version. Nothing changes on the site until it is saved. */
export async function openVersion(name: string): Promise<Content | null> {
  if (!(await getUser())) return null;
  return readVersion(String(name));
}

export type LoginChange = { error?: string; done?: boolean };

export async function updateLogin(_: LoginChange, form: FormData): Promise<LoginChange> {
  if (!(await getUser())) return { error: SIGNED_OUT };
  if (text(form, "next") !== text(form, "again")) return { error: "The two new passwords are different." };
  const error = await changePassword(text(form, "current"), text(form, "user").trim(), text(form, "next"));
  return error ? { error } : { done: true };
}
