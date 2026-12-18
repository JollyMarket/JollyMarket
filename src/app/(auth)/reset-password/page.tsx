"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Field } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const { error } = await createClient().auth.updateUser({ password: String(new FormData(e.currentTarget).get("password")) });
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    router.replace("/app");
    router.refresh();
  }

  return (
    <Card className="p-6">
      <h1 className="font-display text-2xl font-semibold">Choose a new password</h1>
      <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-4">
        <Field label="New password" name="password" type="password" autoComplete="new-password" required minLength={8} />
        {error ? <Alert>{error}</Alert> : null}
        <Button type="submit" disabled={busy}>
          Save password
        </Button>
      </form>
    </Card>
  );
}
