"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Field } from "@/components/ui";
import { track } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const { error } = await createClient().auth.resetPasswordForEmail(String(new FormData(e.currentTarget).get("email")), {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    setBusy(false);
    if (error) setError(error.message);
    else {
      track("password_reset_requested");
      setSent(true);
    }
  }

  return (
    <Card className="p-6">
      <h1 className="heading text-display-3">Reset your password</h1>
      {sent ? (
        <div className="mt-5">
          <Alert tone="info">If that email has an account, a reset link is on its way.</Alert>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-4">
          <Field label="Email" name="email" type="email" autoComplete="email" required />
          {error ? <Alert>{error}</Alert> : null}
          <Button type="submit" disabled={busy}>
            Send reset link
          </Button>
        </form>
      )}
      <p className="mt-5 text-small text-muted">
        <Link className="inline-flex min-h-11 items-center underline underline-offset-4 sm:min-h-0" href="/login">
          Back to sign in
        </Link>
      </p>
    </Card>
  );
}
