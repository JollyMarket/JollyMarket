"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, Button, Field } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { track } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";

const NAME_MAX = 60;
const DESCRIPTION_MAX = 500;

/** Creates a Jolly via `create_jolly` and opens it. */
export function CreateJollyForm() {
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    if (!name) {
      setError("Give your Jolly a name.");
      return;
    }
    setBusy(true);
    setError(null);
    const { data: id, error } = await createClient().rpc("create_jolly", {
      p_name: name,
      p_description: description.trim() || undefined,
    });
    if (error) {
      setError(friendlyError(error));
      setBusy(false);
      return;
    }
    track("jolly_created");
    router.push(`/j/${id}`);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <Field label="Name" name="name" required maxLength={NAME_MAX} placeholder="The Hendersons' Holiday Market" autoComplete="off" />
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-ink">
          Description <span className="font-normal text-muted">(optional)</span>
        </span>
        <textarea
          name="description"
          rows={3}
          maxLength={DESCRIPTION_MAX}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Who it's for and what you'll bet on."
          className="resize-y rounded-xl border border-line bg-surface px-3.5 py-2.5 text-base text-ink outline-none ring-gold/40 placeholder:text-muted focus:border-gold focus:ring-2"
        />
        <span className="num self-end text-xs text-muted">
          {description.length}/{DESCRIPTION_MAX}
        </span>
      </label>
      {error ? <Alert>{error}</Alert> : null}
      <Button type="submit" disabled={busy}>
        {busy ? "Creating…" : "Create Jolly"}
      </Button>
      <p className="text-xs text-muted">You&apos;ll start with 100 tokens and be the Jolly&apos;s first market maker.</p>
    </form>
  );
}
