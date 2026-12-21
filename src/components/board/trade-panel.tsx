"use client";

import { FunctionsHttpError } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { LmsrError, quoteBuy, quoteSell, type Quote } from "@shared/lmsr";
import { Alert, buttonClass } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { formatChance, formatPrice, formatShares, formatTokens } from "@/lib/format";
import { isTradable, type Market, type Outcome } from "@/lib/board";
import { track } from "@/lib/analytics";
import { tokensBucket } from "@/lib/analytics-catalog";
import { createClient } from "@/lib/supabase/client";

interface Props {
  market: Market;
  outcomes: Outcome[];
  prices: number[];
  held: number[];
  balance: number;
  initialOutcomeId: string | null;
  now: Date;
  onTradeStart: () => void;
  onTradeFailed: () => void;
  onTraded: (marketId: string) => void;
}

const QUICK = [1, 5, 10, 25];

export function TradePanel({ market, outcomes, prices, held, balance, initialOutcomeId, now, onTradeStart, onTradeFailed, onTraded }: Props) {
  const router = useRouter();
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [idx, setIdx] = useState(() => Math.max(0, outcomes.findIndex((o) => o.id === initialOutcomeId)));
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const tradable = isTradable(market, now);
  const binary = outcomes.length === 2;
  const value = Number(input);

  const { quote, problem } = useMemo((): { quote: Quote | null; problem: string | null } => {
    if (!input || !Number.isFinite(value) || value <= 0) return { quote: null, problem: null };
    const q = outcomes.map((o) => o.q);
    try {
      if (side === "buy") {
        const amount = Math.round(value * 100) / 100;
        if (amount < 0.01) return { quote: null, problem: "Minimum is 0.01 tokens." };
        if (amount > balance) return { quote: null, problem: "That's more than your balance." };
        return { quote: quoteBuy(q, market.b, idx, amount), problem: null };
      }
      if (value > held[idx] + 1e-9) return { quote: null, problem: `You hold ${formatShares(held[idx])} shares.` };
      const qt = quoteSell(q, market.b, idx, Math.min(value, held[idx]));
      return qt.tokens > 0 ? { quote: qt, problem: null } : { quote: null, problem: "Too small to sell." };
    } catch (e) {
      const why = e instanceof LmsrError && /already priced/.test(e.message) ? e.message : "That size isn't possible";
      return { quote: null, problem: `${why.charAt(0).toUpperCase()}${why.slice(1)}.` };
    }
  }, [input, value, side, idx, balance, held, outcomes, market.b]);

  async function submit() {
    if (!quote) return;
    setBusy(true);
    setError(null);
    setDone(null);
    onTradeStart();
    const body =
      side === "buy"
        ? { marketId: market.id, outcomeId: outcomes[idx].id, side, amount: quote.tokens }
        : { marketId: market.id, outcomeId: outcomes[idx].id, side, shares: quote.shares };
    const supabase = createClient();
    const call = async () => {
      const res = await supabase.functions.invoke("trade", { body });
      let detail: { error?: string; code?: string } = {};
      if (res.error instanceof FunctionsHttpError) detail = await res.error.context.json().catch(() => ({}));
      return { ...res, detail };
    };
    let { data, error, detail } = await call();
    if (error && detail.code === "JM503") {
      // The market was busy through every server-side attempt: one more try after a short random pause.
      await new Promise((r) => setTimeout(r, 300 + Math.random() * 400));
      ({ data, error, detail } = await call());
    }
    setBusy(false);
    if (error) {
      track("trade_failed", { side, code: detail.code ?? "network" });
      onTradeFailed();
      setError(friendlyError({ code: detail.code, message: detail.error ?? error.message }));
      return;
    }
    track("trade_completed", { side, market_type: binary ? "binary" : "multi", tokens_bucket: tokensBucket(data.tokens) });
    const label = outcomes[idx].label;
    setDone(
      side === "buy"
        ? `Bought ${formatShares(data.shares)} ${label} for ${formatTokens(data.tokens)}.`
        : `Sold ${formatShares(data.shares)} ${label} for ${formatTokens(data.tokens)}.`,
    );
    setInput("");
    onTraded(market.id);
    router.refresh();
  }

  if (!tradable) {
    return (
      <div className="rounded-card border border-line bg-surface-2 p-4 text-small text-muted">
        {market.status === "open" ? "Trading has closed. Waiting for the resolution." : "This market is settled."}
      </div>
    );
  }

  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <div className="flex gap-4 border-b border-line text-small font-semibold" role="group" aria-label="Buy or sell">
        {(["buy", "sell"] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={side === s}
            onClick={() => {
              setSide(s);
              setInput("");
              setError(null);
            }}
            className={`-mb-px inline-flex min-h-11 items-center border-b-2 capitalize sm:min-h-9 ${side === s ? "border-ink text-ink" : "border-transparent text-muted"}`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className={`mt-4 grid gap-2 ${binary ? "grid-cols-2" : "grid-cols-1"}`} role="radiogroup" aria-label="Outcome">
        {outcomes.map((o, i) => {
          const selected = i === idx;
          const no = binary && i === 1;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setIdx(i)}
              className={`flex min-h-11 items-center justify-between rounded-control border px-3 text-small font-semibold transition-colors ${
                binary
                  ? selected
                    ? no
                      ? "border-market-no bg-market-no text-on-market-no"
                      : "border-market-yes bg-market-yes text-on-market-yes"
                    : no
                      ? "border-transparent bg-market-no-soft text-market-no"
                      : "border-transparent bg-market-yes-soft text-market-yes"
                  : selected
                    ? "border-ink bg-ink text-bg"
                    : "border-line bg-surface hover:bg-surface-2"
              }`}
            >
              <span className="truncate">{o.label}</span>
              <span className="num">{formatPrice(prices[i])}</span>
            </button>
          );
        })}
      </div>

      <label className="mt-4 block text-small">
        <span className="flex justify-between font-medium">
          {side === "buy" ? "Amount (tokens)" : "Shares to sell"}
          <span className="num font-normal text-muted">
            {side === "buy" ? `Balance ${formatTokens(balance)}` : `You hold ${formatShares(held[idx])}`}
          </span>
        </span>
        <input
          inputMode="decimal"
          value={input}
          onChange={(e) => setInput(e.target.value.replace(/[^\d.]/g, ""))}
          placeholder="0"
          className="num mt-1.5 w-full rounded-control border border-line bg-bg px-3.5 py-3 text-right text-display-3 font-semibold focus:border-ink"
        />
      </label>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {side === "buy"
          ? QUICK.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setInput(String(Math.min(balance, (Number(input) || 0) + n).toFixed(2)).replace(/\.00$/, ""))}
                className="num min-h-11 rounded-chip border border-line px-3 text-caption font-semibold hover:bg-surface-2 sm:min-h-8"
              >
                +{n}
              </button>
            ))
          : null}
        <button
          type="button"
          onClick={() => setInput(side === "buy" ? String(Math.floor(balance * 100) / 100) : String(held[idx]))}
          className="min-h-11 rounded-chip border border-line px-3 text-caption font-semibold hover:bg-surface-2 sm:min-h-8"
        >
          Max
        </button>
      </div>

      {quote ? (
        <dl className="mt-4 space-y-1.5 text-small">
          <Row label={side === "buy" ? "Shares" : "You receive"} value={side === "buy" ? formatShares(quote.shares) : `${formatTokens(quote.tokens)} tokens`} />
          <Row label="Avg price" value={formatPrice(quote.avgPrice)} />
          {side === "buy" ? (
            <Row
              label="Payout if it wins"
              value={`${formatTokens(quote.shares)} (+${Math.round((quote.shares / quote.tokens - 1) * 100)}%)`}
              strong
            />
          ) : null}
          <Row label={`${outcomes[idx].label} after`} value={`${formatChance(quote.pricesBefore[idx])} → ${formatChance(quote.pricesAfter[idx])}`} />
        </dl>
      ) : null}
      {problem ? <p className="mt-3 text-small text-cranberry-deep">{problem}</p> : null}
      {error ? (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      {done ? (
        <div className="mt-3">
          <Alert tone="info">{done}</Alert>
        </div>
      ) : null}

      <button
        type="button"
        disabled={!quote || busy}
        onClick={submit}
        className={buttonClass(binary ? (idx === 1 ? "no" : "yes") : "primary", { size: "lg", className: "mt-4 w-full" })}
      >
        {busy ? "Placing…" : `${side === "buy" ? "Buy" : "Sell"} ${outcomes[idx].label}`}
      </button>
      <p className="mt-2 text-center text-caption text-muted">Each winning share pays 1 token. Prices move as people trade.</p>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={`num ${strong ? "font-semibold text-delta-up" : ""}`}>{value}</dd>
    </div>
  );
}
