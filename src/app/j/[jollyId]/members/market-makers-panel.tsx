"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Button, Card } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { track } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";
import { LocalDate } from "./local-date";

interface MakerCandidate {
  userId: string;
  name: string;
  username: string;
  /** Live grant, if any; `expiresAt: null` = permanent. */
  grant: { expiresAt: string | null } | null;
}

const DURATIONS = [
  { value: "permanent", label: "Permanent", days: null },
  { value: "1d", label: "1 day", days: 1 },
  { value: "7d", label: "7 days", days: 7 },
  { value: "30d", label: "30 days", days: 30 },
] as const;

/** Owner-only: appoint or revoke market makers among non-owner members. */
export function MarketMakersPanel({ jollyId, members }: { jollyId: string; members: MakerCandidate[] }) {
  return (
    <Card className="p-5">
      <h2 className="font-display text-xl font-semibold">Market makers</h2>
      <p className="mt-1 text-sm text-muted">
        Market makers can create markets. As the creator you&apos;re always one; appoint others for good or for a while.
      </p>
      {members.length ? (
        <ul className="mt-4 divide-y divide-line">
          {members.map((m) => (
            <MakerRow key={m.userId} jollyId={jollyId} member={m} />
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted">Invite people first — then you can appoint them here.</p>
      )}
    </Card>
  );
}

function MakerRow({ jollyId, member }: { jollyId: string; member: MakerCandidate }) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]["value"]>("permanent");
  const [busy, setBusy] = useState<"grant" | "revoke" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const disabled = busy !== null || refreshing;
  const selectId = `mm-duration-${member.userId}`;

  async function run(action: "grant" | "revoke") {
    setBusy(action);
    setError(null);
    const supabase = createClient();
    const days = DURATIONS.find((d) => d.value === duration)?.days ?? null;
    const { error } =
      action === "grant"
        ? await supabase.rpc("grant_market_maker", {
            p_jolly: jollyId,
            p_user: member.userId,
            p_expires_at: days === null ? undefined : new Date(Date.now() + days * 86_400_000).toISOString(),
          })
        : await supabase.rpc("revoke_market_maker", { p_jolly: jollyId, p_user: member.userId });
    setBusy(null);
    if (error) {
      setError(friendlyError(error));
      return;
    }
    if (action === "grant") track("market_maker_granted", { duration });
    startTransition(() => router.refresh());
  }

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="truncate font-semibold">
            {member.name}
            {member.username && member.username !== member.name ? (
              <span className="ml-2 text-sm font-normal text-muted">@{member.username}</span>
            ) : null}
          </p>
          <p className="text-xs text-muted">
            {!member.grant ? (
              "Not a market maker"
            ) : member.grant.expiresAt ? (
              <>
                Market maker until <LocalDate iso={member.grant.expiresAt} />
              </>
            ) : (
              "Market maker · permanent"
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <label htmlFor={selectId} className="sr-only">
            Market maker duration for {member.name}
          </label>
          <select
            id={selectId}
            value={duration}
            onChange={(e) => setDuration(e.target.value as typeof duration)}
            disabled={disabled}
            className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-sm text-ink outline-none ring-gold/40 focus:border-gold focus:ring-2 sm:flex-none"
          >
            {DURATIONS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
          <Button type="button" variant="secondary" className="px-3 py-1.5" disabled={disabled} onClick={() => run("grant")}>
            {busy === "grant" ? "Saving…" : member.grant ? "Update" : "Grant"}
          </Button>
          {member.grant ? (
            <button
              type="button"
              onClick={() => run("revoke")}
              disabled={disabled}
              className="rounded-lg px-2 py-1.5 text-sm font-semibold text-cranberry hover:bg-cranberry-soft disabled:opacity-50"
            >
              {busy === "revoke" ? "Revoking…" : "Revoke"}
            </button>
          ) : null}
        </div>
      </div>
      {error ? (
        <div className="mt-2">
          <Alert>{error}</Alert>
        </div>
      ) : null}
    </li>
  );
}
