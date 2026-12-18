"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { Alert, Button, Card } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { track } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";
import { LocalDate } from "./local-date";

export type InviteStatus = "active" | "expired" | "revoked" | "used up";

export interface InviteRow {
  id: string;
  code: string;
  expiresAt: string | null;
  maxUses: number | null;
  useCount: number;
  status: InviteStatus;
}

const EXPIRY = [
  { value: "never", label: "Never", ms: null },
  { value: "24h", label: "24 hours", ms: 24 * 3600_000 },
  { value: "7d", label: "7 days", ms: 7 * 24 * 3600_000 },
] as const;

const STATUS_CLASS: Record<InviteStatus, string> = {
  active: "bg-pine-soft text-pine",
  expired: "bg-surface-2 text-muted",
  revoked: "bg-cranberry-soft text-cranberry",
  "used up": "bg-surface-2 text-muted",
};

const subscribe = () => () => {};

const selectClass =
  "rounded-xl border border-line bg-surface px-3 py-2.5 text-base text-ink outline-none ring-gold/40 focus:border-gold focus:ring-2";

/** Owner-only: create, copy and revoke invite links. */
export function InvitePanel({ jollyId, invites, full }: { jollyId: string; invites: InviteRow[]; full: boolean }) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const origin = useSyncExternalStore(
    subscribe,
    () => window.location.origin,
    () => "",
  );

  const active = invites.filter((i) => i.status === "active");
  const past = invites.filter((i) => i.status !== "active");

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const ms = EXPIRY.find((x) => x.value === form.get("expiry"))?.ms ?? null;
    const maxUses = String(form.get("max_uses") ?? "").trim();
    setBusy(true);
    setError(null);
    const { error } = await createClient().rpc("create_invite", {
      p_jolly: jollyId,
      p_expires_at: ms === null ? undefined : new Date(Date.now() + ms).toISOString(),
      p_max_uses: maxUses ? Number(maxUses) : undefined,
    });
    setBusy(false);
    if (error) {
      setError(friendlyError(error));
      return;
    }
    track("invite_link_created", {
      expires: String(form.get("expiry") ?? "never") as "never" | "24h" | "7d",
      max_uses: maxUses ? Number(maxUses) : null,
    });
    startTransition(() => router.refresh());
  }

  return (
    <Card className="p-5">
      <h2 className="font-display text-xl font-semibold">Invite links</h2>
      <p className="mt-1 text-sm text-muted">Anyone with an active link can join. Everyone starts with 100 tokens.</p>
      {full ? (
        <div className="mt-3">
          <Alert tone="info">Your Jolly is full — links won&apos;t let anyone else in.</Alert>
        </div>
      ) : null}

      <form onSubmit={create} className="mt-4 grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Expires</span>
          <select name="expiry" defaultValue="7d" className={selectClass}>
            {EXPIRY.map((x) => (
              <option key={x.value} value={x.value}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Max uses</span>
          <input
            name="max_uses"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            placeholder="Unlimited"
            className={`${selectClass} min-w-0 placeholder:text-muted`}
          />
        </label>
        {error ? (
          <div className="col-span-2">
            <Alert>{error}</Alert>
          </div>
        ) : null}
        <Button type="submit" className="col-span-2" disabled={busy || refreshing}>
          {busy ? "Creating…" : "Create invite link"}
        </Button>
      </form>

      {active.length ? (
        <ul className="mt-5 flex flex-col gap-3">
          {active.map((i) => (
            <InviteItem key={i.id} invite={i} url={`${origin}/invite/${i.code}`} />
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-sm text-muted">No active links yet.</p>
      )}

      {past.length ? (
        <details className="mt-5">
          <summary className="cursor-pointer text-sm font-medium text-muted hover:text-ink">Past links ({past.length})</summary>
          <ul className="mt-3 flex flex-col gap-2">
            {past.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-3 py-2 text-sm">
                <span className="num truncate text-muted">/invite/{i.code}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <Uses invite={i} />
                  <StatusBadge status={i.status} />
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Card>
  );
}

function InviteItem({ invite, url }: { invite: InviteRow; url: string }) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      track("invite_link_copied");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Couldn't copy — select the link and copy it manually.");
    }
  }

  async function revoke() {
    setBusy(true);
    setError(null);
    const { error } = await createClient().rpc("revoke_invite", { p_invite: invite.id });
    setBusy(false);
    if (error) {
      setError(friendlyError(error));
      return;
    }
    startTransition(() => router.refresh());
  }

  return (
    <li className="rounded-xl border border-line p-3">
      <div className="flex gap-2">
        <input
          readOnly
          value={url}
          aria-label="Invite link"
          onFocus={(e) => e.currentTarget.select()}
          className="num min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-sm text-ink outline-none focus:border-gold"
        />
        <Button type="button" variant="secondary" className="px-3 py-2" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </Button>
        <span role="status" className="sr-only">
          {copied ? "Invite link copied" : ""}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <StatusBadge status={invite.status} />
          <Uses invite={invite} />
          <span>·</span>
          {invite.expiresAt ? (
            <span>
              Expires <LocalDate iso={invite.expiresAt} />
            </span>
          ) : (
            <span>Never expires</span>
          )}
        </span>
        <button
          type="button"
          onClick={revoke}
          disabled={busy || refreshing}
          className="rounded-lg px-2 py-1 font-semibold text-cranberry hover:bg-cranberry-soft disabled:opacity-50"
        >
          {busy ? "Revoking…" : "Revoke"}
        </button>
      </div>
      {error ? (
        <div className="mt-2">
          <Alert>{error}</Alert>
        </div>
      ) : null}
    </li>
  );
}

function Uses({ invite }: { invite: InviteRow }) {
  return (
    <span className="num text-xs text-muted">
      {invite.useCount}
      {invite.maxUses !== null ? ` / ${invite.maxUses}` : ""} used
    </span>
  );
}

function StatusBadge({ status }: { status: InviteStatus }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_CLASS[status]}`}>{status}</span>;
}
