"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { track } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";

/** Accepts the invite (membership + 100-token grant) and opens the Jolly. */
export function JoinButton({ code, jollyName }: { code: string; jollyName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function join() {
    setBusy(true);
    setError(null);
    const { data: jollyId, error } = await createClient().rpc("accept_invite", { p_code: code });
    if (error) {
      setError(friendlyError(error));
      setBusy(false);
      return;
    }
    track("invite_accepted");
    router.push(`/j/${jollyId}`);
    router.refresh();
  }

  return (
    <>
      {error ? <Alert>{error}</Alert> : null}
      <Button type="button" onClick={join} disabled={busy}>
        {busy ? "Joining…" : `Join ${jollyName}`}
      </Button>
    </>
  );
}
