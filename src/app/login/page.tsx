"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/database/supabase-browser";
import { HiveLogo } from "@/components/brand/hive-logo";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const { error: authError } = await getSupabaseBrowserClient().auth.signInWithPassword({ email, password });
      if (authError) throw authError;
      const response = await fetch("/api/ops/session", { cache: "no-store" });
      if (!response.ok) {
        const result = await response.json();
        await getSupabaseBrowserClient().auth.signOut();
        throw new Error(result.error?.message ?? "Your account needs an active operator profile.");
      }
      const params = new URLSearchParams(window.location.search);
      const next = params.get("next");
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
      router.replace(safeNext);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign in failed.");
    } finally { setBusy(false); }
  }

  return <main className="min-h-screen grid place-items-center bg-background px-4">
    <form onSubmit={signIn} className="w-full max-w-sm rounded-xl border bg-card p-7 shadow-sm space-y-5">
      <div className="flex items-center gap-3">
        <HiveLogo className="h-10 w-10 shrink-0 shadow-sm rounded-xl" />
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Hive - NV Operator</p>
          <h1 className="text-xl font-semibold">Operations sign in</h1>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">Use your assigned operator account.</p>
      <label className="block text-sm font-medium">Email<input className="mt-1 w-full rounded-md border bg-background px-3 py-2" type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="block text-sm font-medium">Password<input className="mt-1 w-full rounded-md border bg-background px-3 py-2" type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <button disabled={busy} type="submit" className="w-full rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  </main>;
}
