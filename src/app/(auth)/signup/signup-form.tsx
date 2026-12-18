"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Field } from "@/components/ui";
import { track } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";

export function SignupForm({ next }: { next: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const joining = next.startsWith("/invite/");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const displayName = String(form.get("displayName") ?? "").trim();
    if (!displayName || displayName.length > 60) {
      setError("Display name must be 1–60 characters and cannot be blank.");
      setBusy(false);
      return;
    }
    const { data, error } = await createClient().auth.signUp({
      email: String(form.get("email")),
      password: String(form.get("password")),
      options: {
        data: { display_name: displayName },
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    if (error) {
      track("signup_failed", { via_invite: joining });
      setError(error.message);
      setBusy(false);
      return;
    }
    track("signup_completed", { via_invite: joining });
    if (!data.session) {
      // Only if email confirmation gets re-enabled on the project.
      setError("Check your inbox to confirm your email, then sign in.");
      setBusy(false);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <Card className="p-6">
      <h1 className="font-display text-2xl font-semibold">{joining ? "Join the Jolly" : "Create your account"}</h1>
      <p className="mt-1 text-sm text-muted">
        {joining ? "Make an account to accept your invite." : "Start a Jolly and invite your people."}
      </p>
      <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-4">
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field
          label="Display Name"
          name="displayName"
          autoComplete="name"
          required
          minLength={1}
          maxLength={60}
          placeholder="Dario A."
          hint="1–60 characters. This is the name your Jolly will see."
        />
        <Field label="Password" name="password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters." />
        {error ? <Alert>{error}</Alert> : null}
        <Button type="submit" disabled={busy}>
          Create account
        </Button>
      </form>
      <p className="mt-5 text-sm text-muted">
        Already have an account?{" "}
        <Link className="underline" href={`/login?next=${encodeURIComponent(next)}`}>
          Sign in
        </Link>
      </p>
    </Card>
  );
}
