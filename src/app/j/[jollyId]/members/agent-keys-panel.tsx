"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Alert, Button, Card } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { LocalDate } from "./local-date";

export type AgentKeyStatus = "active" | "expired" | "revoked";

export interface AgentKeyRow {
  id: string;
  userId: string;
  holder: string;
  name: string;
  keyPrefix: string;
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  status: AgentKeyStatus;
}

const EXPIRY = [
  { value: "1d", label: "1 day", days: 1 },
  { value: "7d", label: "7 days", days: 7 },
  { value: "30d", label: "30 days", days: 30 },
  { value: "90d", label: "90 days", days: 90 },
] as const;

const STATUS_CLASS: Record<AgentKeyStatus, string> = {
  active: "bg-pine-soft text-pine",
  expired: "bg-surface-2 text-muted",
  revoked: "bg-cranberry-soft text-cranberry",
};

const inputClass =
  "rounded-xl border border-line bg-surface px-3 py-2.5 text-base text-ink outline-none ring-gold/40 focus:border-gold focus:ring-2";

/**
 * Owner or market maker allowed to resolve: mint, copy (once) and revoke agent keys for the `mcp`
 * Edge Function (ADR-022). The plaintext key lives only in this component's state.
 */
export function AgentKeysPanel({
  jollyId,
  isOwner,
  meId,
  mcpUrl,
  keys,
}: {
  jollyId: string;
  isOwner: boolean;
  meId: string;
  mcpUrl: string;
  keys: AgentKeyRow[];
}) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  const active = keys.filter((k) => k.status === "active");
  const past = keys.filter((k) => k.status !== "active");

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const days = EXPIRY.find((x) => x.value === form.get("expiry"))?.days ?? 30;
    setBusy(true);
    setError(null);
    setCreated(null);
    const { data, error } = await createClient().rpc("create_agent_key", {
      p_jolly: jollyId,
      p_name: String(form.get("name") ?? ""),
      p_expires_at: new Date(Date.now() + days * 86_400_000).toISOString(),
    });
    setBusy(false);
    if (error) {
      setError(friendlyError(error));
      return;
    }
    formEl.reset();
    setCreated(data);
    startTransition(() => router.refresh());
  }

  return (
    <Card className="p-5">
      <h2 className="font-display text-xl font-semibold">Agent keys</h2>
      <p className="mt-1 text-sm text-muted">
        Let an AI agent (Claude Code, Codex, Cursor, VS Code) research and resolve{" "}
        {isOwner ? "any market in this Jolly" : "the markets you wrote"} for you. It acts as you, with your current
        permissions, and must attach evidence and a write-up. Resolving pays out immediately.
      </p>

      <form onSubmit={create} className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-3">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm">
          <span className="font-medium">Name</span>
          <input name="name" required maxLength={60} placeholder="e.g. Claude Code on my laptop" className={`${inputClass} placeholder:text-muted`} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Expires in</span>
          <select name="expiry" defaultValue="30d" className={inputClass}>
            {EXPIRY.map((x) => (
              <option key={x.value} value={x.value}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
        {error ? (
          <div className="col-span-2">
            <Alert>{error}</Alert>
          </div>
        ) : null}
        <Button type="submit" className="col-span-2" disabled={busy || refreshing}>
          {busy ? "Creating…" : "Create agent key"}
        </Button>
      </form>

      {created ? <NewKey agentKey={created} mcpUrl={mcpUrl} onDone={() => setCreated(null)} /> : null}

      {active.length ? (
        <ul className="mt-5 flex flex-col gap-3">
          {active.map((k) => (
            <KeyItem key={k.id} agentKey={k} showHolder={isOwner} meId={meId} />
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-sm text-muted">No active keys.</p>
      )}

      {past.length ? (
        <details className="mt-5">
          <summary className="cursor-pointer text-sm font-medium text-muted hover:text-ink">Past keys ({past.length})</summary>
          <ul className="mt-3 flex flex-col gap-2">
            {past.map((k) => (
              <li key={k.id} className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-3 py-2 text-sm">
                <span className="min-w-0 truncate text-muted">
                  {k.name} <span className="num">{k.keyPrefix}…</span>
                  {isOwner ? ` · ${k.userId === meId ? "you" : k.holder}` : null}
                </span>
                <StatusBadge status={k.status} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Card>
  );
}

function NewKey({ agentKey, mcpUrl, onDone }: { agentKey: string; mcpUrl: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const command = `claude mcp add --transport http jollymarket ${mcpUrl} --header "Authorization: Bearer ${agentKey}"`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(agentKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Couldn't copy — select the key and copy it manually.");
    }
  }

  return (
    <div className="mt-5 rounded-xl border border-gold/40 bg-gold/10 p-3">
      <p className="text-sm font-semibold">Your new key</p>
      <div className="mt-2 flex gap-2">
        <input
          readOnly
          value={agentKey}
          aria-label="New agent key"
          onFocus={(e) => e.currentTarget.select()}
          className="num min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 py-2 text-sm text-ink outline-none focus:border-gold"
        />
        <Button type="button" variant="secondary" className="px-3 py-2" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </Button>
        <span role="status" className="sr-only">
          {copied ? "Agent key copied" : ""}
        </span>
      </div>
      <p className="mt-3 text-xs text-muted">Add it to Claude Code (other MCP clients: same URL and header):</p>
      <pre className="mt-1 overflow-x-auto rounded-lg bg-surface px-2.5 py-2 text-xs">
        <code>{command}</code>
      </pre>
      <p className="mt-2 text-xs font-medium">This key won&apos;t be shown again.</p>
      {error ? (
        <div className="mt-2">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      <button type="button" onClick={onDone} className="mt-2 text-xs font-semibold text-muted hover:text-ink">
        Done, I&apos;ve saved it
      </button>
    </div>
  );
}

function KeyItem({ agentKey, showHolder, meId }: { agentKey: AgentKeyRow; showHolder: boolean; meId: string }) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function revoke() {
    if (!window.confirm(`Revoke “${agentKey.name}”? Agents using it stop working immediately.`)) return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().rpc("revoke_agent_key", { p_key: agentKey.id });
    setBusy(false);
    if (error) {
      setError(friendlyError(error));
      return;
    }
    startTransition(() => router.refresh());
  }

  return (
    <li className="rounded-xl border border-line p-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate font-semibold">{agentKey.name}</p>
        <span className="num shrink-0 text-xs text-muted">{agentKey.keyPrefix}…</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <StatusBadge status={agentKey.status} />
          {showHolder ? <span>{agentKey.userId === meId ? "Yours" : agentKey.holder}</span> : null}
          <span>
            Expires <LocalDate iso={agentKey.expiresAt} />
          </span>
          <span>·</span>
          {agentKey.lastUsedAt ? (
            <span>
              Last used <LocalDate iso={agentKey.lastUsedAt} />
            </span>
          ) : (
            <span>Never used</span>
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

function StatusBadge({ status }: { status: AgentKeyStatus }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_CLASS[status]}`}>{status}</span>;
}
