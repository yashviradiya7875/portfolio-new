"use client";

import Image from "next/image";
import { useActionState } from "react";
import monogram from "@/assets/monogram.webp";
import { login } from "./actions";

export function Login({ ready }: { ready: boolean }) {
  const [error, action, busy] = useActionState(login, null);
  return (
    <main className="login">
      <form action={action} className="login__form">
        <Image src={monogram} alt="" className="size-10" />
        <h1 className="text-[1.75rem] leading-tight tracking-tight">Sign in to edit your website</h1>
        {ready ? (
          <>
            <label className="field">
              <span className="field__label">Username</span>
              <input name="user" autoComplete="username" autoCapitalize="none" required className="input" />
            </label>
            <label className="field">
              <span className="field__label">Password</span>
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="input"
              />
            </label>
            <p role="alert" className="problem empty:hidden">
              {busy ? null : error}
            </p>
            <button disabled={busy} className="button button--main">
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </>
        ) : (
          <p className="text-silver">
            There is no login yet. Run <code className="font-mono">npm run admin:login</code> in the project
            folder, then reload this page.
          </p>
        )}
      </form>
    </main>
  );
}
