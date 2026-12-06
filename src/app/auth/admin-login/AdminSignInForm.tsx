"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { validateRedirectDestination } from "@/lib/auth/redirect-validator";

export default function AdminSignInForm() {
  const params = useSearchParams();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(form.get("email") ?? "").trim(),
          password: form.get("password"),
          portal: "admin",
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Unable to sign in. Please try again.");
      }
      const next = validateRedirectDestination(params.get("redirectUrl"));
      const path = next?.split(/[?#]/, 1)[0];
      window.location.replace((path === "/admin" || path?.startsWith("/admin/")) && path !== "/admin/login" ? next! : "/admin");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to sign in. Please try again.");
      setBusy(false);
    }
  }

  return (
    <main id="main-content" className="grid min-h-dvh place-items-center bg-slate-50 px-6 py-12 text-slate-950">
      <section className="w-full max-w-sm space-y-6">
        <header>
          <h1 className="text-3xl font-semibold tracking-tight">Admin sign-in</h1>
          <p className="mt-2 text-sm text-slate-600">Use your EdWorld administrator account.</p>
        </header>
        <form onSubmit={signIn} className="space-y-4" aria-busy={busy}>
          <label className="block text-sm font-medium">
            Email address
            <input name="email" type="email" autoComplete="username" required className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-3" />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input name="password" type="password" autoComplete="current-password" required className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-3" />
          </label>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button type="submit" disabled={busy} className="min-h-11 w-full rounded-lg bg-blue-700 px-4 font-semibold text-white disabled:opacity-60">
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <div className="flex flex-wrap justify-between gap-3 text-sm text-blue-700">
          <Link href="/login">Student sign-in</Link>
          <Link href="/auth/forgot-password">Reset password</Link>
        </div>
      </section>
    </main>
  );
}
