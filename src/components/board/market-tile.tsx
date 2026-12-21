"use client";

import { MarketCard } from "@/components/market-card";
import { Pill } from "@/components/ui";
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
    <MarketCard
      title={market.title}
      onOpen={() => onOpen(market.id)}
      chance={binary && market.status === "open" ? ps[0] : undefined}
      footer={
        <>
          <span className="num">{formatTokens(vol)} tokens traded</span>
          {market.status === "open" && market.close_time ? (
            <span>{tradable ? `Closes ${formatRelative(market.close_time, now)}` : "Closed · awaiting resolution"}</span>
          ) : null}
          {held.length ? (
            <Pill className="num ml-auto font-medium">You: {held.map((h) => `${formatShares(h.shares)} ${h.label}`).join(" · ")}</Pill>
          ) : null}
        </>
      }
    >
      {market.status === "resolved" && winner ? (
        <Pill tone={binary ? (winner.position === 1 ? "no" : "yes") : "neutral"} className="text-small">
          <span aria-hidden>✓</span> Resolved: {winner.label}
        </Pill>
      ) : market.status === "cancelled" ? (
        <Pill className="text-small text-muted">Cancelled · refunded</Pill>
      ) : binary ? (
        <div className="grid grid-cols-2 gap-2">
          {outs.map((o, i) => (
            <button
              key={o.id}
              type="button"
              disabled={!tradable}
              onClick={() => onOpen(market.id, o.id)}
              className={`flex min-h-11 items-center justify-between rounded-control px-3 text-small font-semibold transition-colors disabled:opacity-60 ${
                i === 0
                  ? "bg-market-yes-soft text-market-yes hover:bg-market-yes hover:text-on-market-yes"
                  : "bg-market-no-soft text-market-no hover:bg-market-no hover:text-on-market-no"
              }`}
            >
              <span>{o.label}</span>
              <span className="num">{formatPrice(ps[i])}</span>
            </button>
          ))}
        </div>
      ) : (
        <ul className="space-y-1">
          {outs
            .map((o, i) => ({ o, p: ps[i] }))
            .sort((a, b) => b.p - a.p)
            .slice(0, 3)
            .map(({ o, p }) => (
              <li key={o.id} className="flex items-center gap-2 text-small">
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                <span className="num w-12 text-right font-semibold">{formatChance(p)}</span>
                <button
                  type="button"
                  disabled={!tradable}
                  onClick={() => onOpen(market.id, o.id)}
                  className="min-h-11 rounded-chip border border-line bg-surface px-2.5 text-caption font-semibold text-ink transition-colors hover:bg-surface-2 disabled:opacity-60 sm:min-h-9"
                >
                  Buy
                </button>
              </li>
            ))}
          {outs.length > 3 ? <li className="text-caption text-muted">+{outs.length - 3} more</li> : null}
        </ul>
      )}
    </MarketCard>
  );
}
