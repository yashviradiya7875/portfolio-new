"use client";

import Image from "next/image";
import { useActionState, useCallback, useEffect, useState, useSyncExternalStore } from "react";
import monogram from "@/assets/monogram.webp";
import { PAGES, schema, type Page } from "@/content/schema";
import type { Content } from "@/content/types";
import { logout, openVersion, save, updateLogin } from "./actions";
import { FieldInput } from "./FieldInput";

type Props = { user: string; initial: Content; revision: string; versions: string[] };
const ACCOUNT: Page = {
  id: "account",
  label: "Login & history",
  about: "Your username, your password and earlier versions.",
  keys: [],
};

/** The open page is kept in the address, so a reload stays where it was. */
const onHash = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};
/** Saving refreshes the route, which drops the hash. The page stays open all the same. */
const readHash = () => {
  const hash = window.location.hash.slice(1);
  if (hash) window.sessionStorage.setItem("admin-page", hash);
  return hash || (window.sessionStorage.getItem("admin-page") ?? "");
};
const useHash = () => useSyncExternalStore(onHash, readHash, () => "");

export function Editor({ user, initial, revision: first, versions: past }: Props) {
  const [content, setContent] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [revision, setRevision] = useState(first);
  const [versions, setVersions] = useState(past);
  const [problems, setProblems] = useState<string[]>([]);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  /** Forms are drawn afresh when the content is replaced from outside. */
  const [round, setRound] = useState(0);
  const hash = useHash();
  const page = PAGES.find((p) => p.id === hash) ?? (hash === ACCOUNT.id ? ACCOUNT : PAGES[0]);
  const changed = content !== saved && JSON.stringify(content) !== JSON.stringify(saved);

  const submit = useCallback(async () => {
    if (!changed || state === "saving") return;
    setState("saving");
    setProblems([]);
    try {
      const result = await save(content, revision);
      if (!result.ok) {
        setProblems(result.problems);
        setState("idle");
        return;
      }
      setSaved(result.content);
      setRevision(result.revision);
      setVersions(result.versions);
      // Typing goes on while the server answers. Only then the text stays as it is.
      setContent((now) => (now === content ? result.content : now));
      setState("saved");
    } catch {
      setProblems(["The server did not answer. Your changes are still here, try again."]);
      setState("idle");
    }
  }, [changed, content, revision, state]);

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void submit();
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [submit]);
  useEffect(() => {
    if (!changed) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);

  const replace = (next: Content) => {
    setContent(next);
    setProblems([]);
    setRound((n) => n + 1);
  };

  return (
    <div className="panel">
      <aside className="side">
        <a href="/admin" className="flex items-center gap-3 px-3 max-lg:hidden">
          <Image src={monogram} alt="" className="size-8" />
          <span className="truncate font-medium">{saved.site.name}</span>
        </a>
        <nav aria-label="Pages of the panel" className="side__nav">
          {[...PAGES, ACCOUNT].map((p) => (
            <a
              key={p.id}
              href={`#${p.id}`}
              aria-current={p.id === page.id ? "page" : undefined}
              className="side__link"
            >
              {p.label}
            </a>
          ))}
        </nav>
        <div className="side__foot">
          <a href="/" target="_blank" className="side__link">
            View website
          </a>
          <form action={logout}>
            <button className="side__link w-full text-left">Sign out</button>
          </form>
        </div>
      </aside>

      <main className="work">
        <header className="work__head">
          <div className="min-w-0">
            <h1 className="text-2xl tracking-tight">{page.label}</h1>
            <p className="mt-1 text-sm text-silver max-sm:hidden">{page.about}</p>
          </div>
          <div className="flex items-center gap-3">
            <p aria-live="polite" className="text-sm text-silver">
              {state === "saving"
                ? ""
                : changed
                  ? "Not saved yet"
                  : state === "saved"
                    ? "Saved, the website is updated"
                    : ""}
            </p>
            {changed && state !== "saving" ? (
              <button type="button" onClick={() => replace(saved)} className="button button--quiet">
                Undo all
              </button>
            ) : null}
            <button
              type="button"
              disabled={!changed || state === "saving"}
              onClick={submit}
              className="button button--main"
            >
              {state === "saving" ? "Saving…" : "Save"}
            </button>
          </div>
        </header>

        <div role="alert">
          {problems.length ? (
            <div className="problems">
              <p className="font-medium">Nothing was saved yet. Please correct this first:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div key={`${page.id}-${round}`} className="work__body">
          {page !== ACCOUNT ? (
            page.keys.map((key) => (
              <FieldInput
                key={key}
                field={schema[key]}
                value={content[key]}
                onChange={(value) => setContent((now) => ({ ...now, [key]: value }))}
              />
            ))
          ) : (
            <Account user={user} versions={versions} onOpen={replace} />
          )}
        </div>
      </main>
    </div>
  );
}

const when = (name: string) =>
  new Date(name.replace(/T(\d\d)-(\d\d)-(\d\d)-(\d+)Z/, "T$1:$2:$3.$4Z")).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });

function Account({
  user,
  versions,
  onOpen,
}: {
  user: string;
  versions: string[];
  onOpen: (c: Content) => void;
}) {
  const [result, action, busy] = useActionState(updateLogin, {});
  const [note, setNote] = useState("");
  const open = async (name: string) => {
    const content = await openVersion(name).catch(() => null);
    if (!content) return setNote("This version could not be opened. You may be signed out.");
    setNote("");
    onOpen(content);
  };
  return (
    <>
      <form action={action} className="group">
        <h2 className="group__title">Login</h2>
        <div className="fields">
          <label className="field">
            <span className="field__label">Username</span>
            <input name="user" defaultValue={user} autoComplete="username" required className="input" />
          </label>
          <label className="field">
            <span className="field__label">New password</span>
            <input name="next" type="password" minLength={10} autoComplete="new-password" className="input" />
            <span className="field__hint">
              At least 10 characters. Leave it empty to keep the present one.
            </span>
          </label>
          <label className="field">
            <span className="field__label">New password again</span>
            <input name="again" type="password" autoComplete="new-password" className="input" />
          </label>
          <label className="field">
            <span className="field__label">Current password (needed)</span>
            <input
              name="current"
              type="password"
              autoComplete="current-password"
              required
              className="input"
            />
          </label>
          <p role="alert" className="problem empty:hidden">
            {result.error}
          </p>
          <div className="flex items-center gap-4">
            <button disabled={busy} className="button">
              {busy ? "Changing…" : "Change login"}
            </button>
            <span role="status" className="text-sm text-silver">
              {result.done ? "Changed. Other devices are signed out." : ""}
            </span>
          </div>
        </div>
      </form>
      <section className="group">
        <h2 className="group__title">Earlier versions</h2>
        <p className="field__hint mb-4">
          Every save keeps the version before it, up to 30. Opening one fills the panel with it. The website
          changes only when you save.
        </p>
        <ul className="list">
          {versions.map((name) => (
            <li key={name} className="entry entry__head">
              <span className="px-4 py-3" suppressHydrationWarning>
                Until {when(name)}
              </span>
              <button type="button" onClick={() => void open(name)} className="button button--quiet mr-2">
                Open
              </button>
            </li>
          ))}
        </ul>
        {versions.length ? null : <p className="text-silver">Nothing yet. Your first save creates one.</p>}
        <p role="alert" className="problem mt-3 empty:hidden">
          {note}
        </p>
      </section>
    </>
  );
}
