"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Field } from "@/components/ui";
import { track } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";

export function LoginForm({ next, linkError }: { next: string; linkError: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"password" | "link">("password");
  const [error, setError] = useState<string | null>(linkError ? "That sign-in link is invalid or has expired." : null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    setBusy(true);
    setError(null);
    const supabase = createClient();
    if (mode === "password") {
      const { error } = await supabase.auth.signInWithPassword({ email, password: String(form.get("password")) });
      if (error) {
        track("login_failed", { method: "password" });
        setError(error.message);
        setBusy(false);
        return;
      }
      track("login_completed", { method: "password" });
      router.replace(next);
      router.refresh();
      return;
    }
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    setBusy(false);
    if (error) setError(error.message);
    else {
      track("magic_link_requested");
      setSent(true);
    }
  }

  return (
    <Card className="p-6">
      <h1 className="font-display text-2xl font-semibold">Welcome back</h1>
      <div className="mt-4 grid grid-cols-2 rounded-xl bg-surface-2 p-1 text-sm" role="group" aria-label="Sign-in method">
        {(["password", "link"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => {
              setMode(m);
              setSent(false);
              setError(null);
            }}
            className={`rounded-lg py-1.5 font-medium ${mode === m ? "bg-surface text-ink shadow-sm" : "text-muted"}`}
          >
            {m === "password" ? "Password" : "Email link"}
          </button>
        ))}
      </div>
      {sent ? (
        <div className="mt-5">
          <Alert tone="info">Check your inbox — we sent you a sign-in link.</Alert>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-4">
          <Field label="Email" name="email" type="email" autoComplete="email" required />
          {mode === "password" ? (
            <Field label="Password" name="password" type="password" autoComplete="current-password" required minLength={8} />
          ) : null}
          {error ? <Alert>{error}</Alert> : null}
          <Button type="submit" disabled={busy}>
            {mode === "password" ? "Sign in" : "Email me a link"}
          </Button>
        </form>
      )}
      <div className="mt-5 flex justify-between text-sm text-muted">
        <Link className="underline" href={`/signup?next=${encodeURIComponent(next)}`}>
          Create an account
        </Link>
        <Link className="underline" href="/forgot-password">
          Forgot password?
        </Link>
      </div>
    </Card>
  );
}
