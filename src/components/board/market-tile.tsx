"use client";

import { formatChance, formatPrice, formatRelative, formatShares, formatTokens } from "@/lib/format";
import { holdings, isTradable, marketPrices, marketVolume, outcomesOf, type BoardState, type Market } from "@/lib/board";

export function MarketTile({
  state,
  market,
  userId,
  now,
  onOpen,
}: {
  state: BoardState;
  market: Market;
  userId: string;
  now: Date;
  onOpen: (marketId: string, outcomeId?: string) => void;
}) {
  const outs = outcomesOf(state, market.id);
  const ps = marketPrices(state, market.id);
  const mine = holdings(state, market.id, userId);
  const vol = marketVolume(state, market.id);
  const tradable = isTradable(market, now);
  const binary = outs.length === 2;
  const resolution = state.resolutions[market.id];
  const winner = resolution ? outs.find((o) => o.id === resolution.winning_outcome_id) : undefined;
  const held = outs.map((o, i) => ({ label: o.label, shares: mine[i] })).filter((h) => h.shares > 0.005);

  return (
    <article className="group flex flex-col rounded-2xl border border-line bg-surface p-4 transition hover:border-muted/40 hover:shadow-sm">
      <button type="button" onClick={() => onOpen(market.id)} className="text-left">
        <div className="flex items-start justify-between gap-3">
          <h3 className="line-clamp-2 font-semibold leading-snug">{market.title}</h3>
          {binary && market.status === "open" ? <ChanceDial p={ps[0]} /> : null}
        </div>
      </button>

      <div className="mt-3 flex-1">
        {market.status === "resolved" && winner ? (
          <p className="inline-flex items-center gap-1.5 rounded-lg bg-pine-soft px-2.5 py-1 text-sm font-semibold text-pine">
            <span aria-hidden>✓</span> Resolved: {winner.label}
          </p>
        ) : market.status === "cancelled" ? (
          <p className="inline-flex rounded-lg bg-surface-2 px-2.5 py-1 text-sm font-semibold text-muted">Cancelled · refunded</p>
        ) : binary ? (
          <div className="grid grid-cols-2 gap-2">
            {outs.map((o, i) => (
              <button
                key={o.id}
                type="button"
                disabled={!tradable}
                onClick={() => onOpen(market.id, o.id)}
                className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold transition disabled:opacity-60 ${
                  i === 0 ? "bg-pine-soft text-pine hover:bg-pine hover:text-on-pine" : "bg-cranberry-soft text-cranberry hover:bg-cranberry hover:text-on-cranberry"
                }`}
              >
                <span>{o.label}</span>
                <span className="num">{formatPrice(ps[i])}</span>
              </button>
            ))}
          </div>
        ) : (
          <ul className="space-y-1.5">
            {outs
              .map((o, i) => ({ o, p: ps[i] }))
              .sort((a, b) => b.p - a.p)
              .slice(0, 3)
              .map(({ o, p }) => (
                <li key={o.id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  <span className="num w-10 text-right font-semibold">{formatChance(p)}</span>
                  <button
                    type="button"
                    disabled={!tradable}
                    onClick={() => onOpen(market.id, o.id)}
                    className="rounded-lg bg-pine-soft px-2 py-0.5 text-xs font-semibold text-pine disabled:opacity-60"
                  >
                    Buy
                  </button>
                </li>
              ))}
            {outs.length > 3 ? <li className="text-xs text-muted">+{outs.length - 3} more</li> : null}
          </ul>
        )}
      </div>

      <footer className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <span className="num">{formatTokens(vol)} vol</span>
        {market.status === "open" && market.close_time ? (
          <span>{tradable ? `Closes ${formatRelative(market.close_time, now)}` : "Closed · awaiting resolution"}</span>
        ) : null}
        {held.length ? (
          <span className="num ml-auto rounded-md bg-surface-2 px-1.5 py-0.5 font-medium text-ink">
            You: {held.map((h) => `${formatShares(h.shares)} ${h.label}`).join(" · ")}
          </span>
        ) : null}
      </footer>
    </article>
  );
}

/** Semi-circular chance gauge, Polymarket-style. */
function ChanceDial({ p }: { p: number }) {
  const r = 18;
  const arc = Math.PI * r;
  return (
    <div className="relative -mt-1 flex w-14 shrink-0 flex-col items-center" aria-label={`${formatChance(p)} chance`}>
      <svg viewBox="0 0 44 26" className="w-14" aria-hidden>
        <path d="M4 22 A18 18 0 0 1 40 22" fill="none" stroke="var(--line)" strokeWidth="4" strokeLinecap="round" />
        <path
          d="M4 22 A18 18 0 0 1 40 22"
          fill="none"
          stroke={p >= 0.5 ? "var(--pine)" : "var(--cranberry)"}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${arc * p} ${arc}`}
        />
      </svg>
      <span className="num -mt-3 text-sm font-semibold">{formatChance(p)}</span>
      <span className="text-[10px] text-muted">chance</span>
    </div>
  );
}
