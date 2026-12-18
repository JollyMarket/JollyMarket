"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { DEFAULT_B, initialQ, maxSubsidy } from "@shared/lmsr";
import { Alert, Button, Card, Field } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { formatTokens } from "@/lib/format";
import { track } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";

const MAX_OUTCOMES = 10;

export function NewMarketForm({ jollyId }: { jollyId: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<"binary" | "multi">("binary");
  const [labels, setLabels] = useState(["", "", ""]);
  const [openingPct, setOpeningPct] = useState(50);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const outcomes = kind === "binary" ? ["Yes", "No"] : labels.map((l) => l.trim()).filter(Boolean);
  const q0 = kind === "binary" ? initialQ(2, DEFAULT_B, openingPct === 50 ? undefined : openingPct / 100) : initialQ(Math.max(outcomes.length, 2), DEFAULT_B);
  const subsidy = maxSubsidy(q0, DEFAULT_B);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (kind === "multi" && new Set(outcomes.map((o) => o.toLowerCase())).size !== outcomes.length) {
      setError("Outcome labels must be different.");
      return;
    }
    if (outcomes.length < 2) {
      setError("Add at least two outcomes.");
      return;
    }
    const close = String(form.get("close") ?? "");
    setBusy(true);
    setError(null);
    const { data, error } = await createClient().rpc("create_market", {
      p_jolly: jollyId,
      p_title: String(form.get("title")),
      p_description: String(form.get("description") ?? ""),
      p_outcomes: outcomes,
      // datetime-local is the viewer's local time; send an absolute instant.
      p_close_time: close ? new Date(close).toISOString() : undefined,
      p_initial_yes_price: kind === "binary" && openingPct !== 50 ? openingPct / 100 : undefined,
    });
    if (error) {
      setError(friendlyError(error));
      setBusy(false);
      return;
    }
    track("market_created", {
      // Same classification as market_viewed / trade_completed: two outcomes is binary.
      market_type: outcomes.length === 2 ? "binary" : "multi",
      outcomes: outcomes.length,
      has_close_time: Boolean(close),
      opening_price_set: kind === "binary" && openingPct !== 50,
    });
    router.push(`/j/${jollyId}?m=${data}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-5">
      <Card className="space-y-4 p-5">
        <Field label="Question" name="title" required minLength={3} maxLength={140} placeholder="Will it snow on Christmas Day?" />
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Rules</span>
          <textarea
            name="description"
            maxLength={5000}
            rows={4}
            placeholder="How exactly will this be judged? What counts, what doesn't, which source decides?"
            className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-base outline-none placeholder:text-muted focus:border-gold focus:ring-2 focus:ring-gold/40"
          />
        </label>
        <Field
          label="Trading closes"
          name="close"
          type="datetime-local"
          hint="Optional. After this, nobody can trade; the market waits for its resolution."
        />
      </Card>

      <Card className="space-y-4 p-5">
        <div className="flex rounded-xl bg-surface-2 p-1 text-sm" role="group" aria-label="Market type">
          {(
            [
              ["binary", "Yes / No"],
              ["multi", "Multiple choice"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={`flex-1 rounded-lg py-1.5 font-medium ${kind === k ? "bg-surface text-ink shadow-sm" : "text-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {kind === "binary" ? (
          <label className="block text-sm">
            <span className="flex justify-between font-medium">
              Opening chance of Yes <span className="num">{openingPct}%</span>
            </span>
            <input
              type="range"
              min={1}
              max={99}
              value={openingPct}
              onChange={(e) => setOpeningPct(Number(e.target.value))}
              className="mt-2 w-full accent-[var(--pine)]"
            />
            <span className="text-xs text-muted">Leave at 50% unless you have a good prior. Traders move it from there.</span>
          </label>
        ) : (
          <div className="space-y-2">
            <p className="text-sm font-medium">Outcomes</p>
            {labels.map((l, i) => (
              <div key={i} className="flex gap-2">
                <input
                  value={l}
                  maxLength={60}
                  onChange={(e) => setLabels(labels.map((x, j) => (j === i ? e.target.value : x)))}
                  placeholder={`Outcome ${i + 1}`}
                  aria-label={`Outcome ${i + 1}`}
                  className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 py-2 text-base outline-none focus:border-gold"
                />
                {labels.length > 2 ? (
                  <button
                    type="button"
                    aria-label={`Remove outcome ${i + 1}`}
                    onClick={() => setLabels(labels.filter((_, j) => j !== i))}
                    className="rounded-xl px-3 text-muted hover:bg-surface-2"
                  >
                    ×
                  </button>
                ) : null}
              </div>
            ))}
            {labels.length < MAX_OUTCOMES ? (
              <button type="button" onClick={() => setLabels([...labels, ""])} className="text-sm font-semibold text-pine">
                + Add outcome
              </button>
            ) : null}
            <p className="text-xs text-muted">Every outcome opens at an equal chance. Exactly one will win.</p>
          </div>
        )}
        <p className="rounded-xl bg-surface-2 px-3.5 py-2.5 text-xs text-muted">
          The Jolly&apos;s treasury backs this market and can lose at most <span className="num font-semibold text-ink">{formatTokens(subsidy)}</span>{" "}
          tokens on it (liquidity b = {DEFAULT_B}).
        </p>
      </Card>

      {error ? <Alert>{error}</Alert> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Creating…" : "Create market"}
        </Button>
      </div>
    </form>
  );
}
