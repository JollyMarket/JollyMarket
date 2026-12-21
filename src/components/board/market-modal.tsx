"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EvidenceList, type Evidence } from "@/components/evidence-list";
import { Markdown } from "@/components/markdown";
import { Pill } from "@/components/ui";
import { track } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";
import { formatChance, formatRelative, formatShares, formatTokens } from "@/lib/format";
import { identityName } from "@/lib/identity";
import { holdings, marketPrices, marketVolume, outcomesOf, tradesOf, type BoardState, type Market } from "@/lib/board";
import { PriceChart } from "./price-chart";
import { TradePanel } from "./trade-panel";

interface Props {
  state: BoardState;
  market: Market;
  initialOutcomeId: string | null;
  me: { userId: string; balance: number };
  now: Date;
  canResolve: boolean;
  jollyId: string;
  onClose: () => void;
  onTradeStart: () => void;
  onTradeFailed: () => void;
  onTraded: (marketId: string) => void;
}

/** Market detail: centered dialog on desktop, full-screen sheet on mobile. URL-driven (?m=<id>). */
export function MarketModal({ state, market, initialOutcomeId, me, now, canResolve, jollyId, onClose, onTradeStart, onTradeFailed, onTraded }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const outs = outcomesOf(state, market.id);
  const ps = marketPrices(state, market.id);
  const held = holdings(state, market.id, me.userId);
  const trades = tradesOf(state, market.id);
  const resolution = state.resolutions[market.id];
  const winner = resolution ? outs.find((o) => o.id === resolution.winning_outcome_id) : undefined;
  const name = (id: string) => {
    const m = state.members[id];
    return m ? identityName(m, "someone") : "someone";
  };

  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [payouts, setPayouts] = useState<{ userId: string; amount: number }[]>([]);
  useEffect(() => {
    if (market.status !== "resolved") return;
    let cancelled = false;
    void createClient()
      .from("ledger_entries")
      .select("account_id, amount")
      .eq("ref_id", market.id)
      .eq("type", "payout")
      .gt("amount", 0)
      .then(({ data }) => {
        if (cancelled || !data) return;
        const byAccount = new Map(Object.values(state.members).map((m) => [m.accountId, m.userId]));
        setPayouts(
          data
            .flatMap((r) => (byAccount.has(r.account_id) ? [{ userId: byAccount.get(r.account_id)!, amount: r.amount }] : []))
            .sort((a, b) => b.amount - a.amount),
        );
      });
    return () => {
      cancelled = true;
    };
    // Members map changes on every balance tick; payouts only need fetching once per settled market.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [market.id, market.status]);
  const viewed = useRef(false);
  useEffect(() => {
    if (viewed.current) return;
    viewed.current = true;
    track("market_viewed", { market_type: outs.length > 2 ? "multi" : "binary", status: market.status });
    // One event per opened market (the modal is keyed by market id).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (market.status !== "resolved") return;
    let cancelled = false;
    void createClient()
      .from("resolution_evidence")
      .select("id, storage_path, file_name, content_type, size_bytes, sha256, created_at")
      .eq("market_id", market.id)
      .order("created_at")
      .then(({ data }) => {
        if (!cancelled && data) setEvidence(data);
      });
    return () => {
      cancelled = true;
    };
  }, [market.id, market.status]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab" || !ref.current) return;
      // Keep Tab inside the dialog.
      const focusable = ref.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, [onClose]);

  const holders = outs.map((o) => ({
    outcome: o,
    rows: Object.values(state.positions)
      .filter((p) => p.outcome_id === o.id && p.shares > 0.005)
      .sort((a, b) => b.shares - a.shares)
      .slice(0, 5)
      .map((p) => ({ userId: p.user_id, shares: p.shares })),
  }));
  const lead = ps.reduce((best, p, i) => (p > ps[best] ? i : best), 0);
  const myPositions = outs
    .map((o, i) => ({ o, shares: held[i], avg: state.positions[`${me.userId}:${o.id}`]?.avg_cost ?? 0, p: ps[i] }))
    .filter((r) => r.shares > 0.005);

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-scrim sm:items-start sm:p-6 sm:pt-[6vh]" onMouseDown={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="market-title"
        tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}
        className="flex w-full flex-col overflow-y-auto bg-bg outline-none sm:max-h-[88vh] sm:max-w-5xl sm:rounded-card sm:border sm:border-line sm:shadow-pop"
      >
        <header className="sticky top-0 z-10 flex items-start gap-3 border-b border-line bg-bg/95 px-5 py-4 backdrop-blur sm:px-6">
          <div className="min-w-0 flex-1">
            <h2 id="market-title" className="heading text-title leading-snug sm:text-display-3">
              {market.title}
            </h2>
            <p className="mt-1 flex flex-wrap gap-x-3 text-caption text-muted">
              <span className="num">{formatTokens(marketVolume(state, market.id))} tokens traded</span>
              <span>by {name(market.creator_id)}</span>
              <span>opened {formatRelative(market.created_at, now)}</span>
              {market.close_time && market.status === "open" ? <span>closes {formatRelative(market.close_time, now)}</span> : null}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-display-3 leading-none text-muted hover:bg-surface-2">
            ×
          </button>
        </header>

        <div className="grid gap-6 px-5 py-5 sm:px-6 lg:grid-cols-[1fr_calc(var(--spacing)*80)]">
          <div className="min-w-0 space-y-6">
            {resolution && winner ? (
              <section className="rounded-card border border-line bg-surface p-4">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  <Pill tone={outs.length === 2 ? (winner.position === 1 ? "no" : "yes") : "neutral"} className="text-small">
                    <span aria-hidden>✓</span> Resolved {winner.label}
                  </Pill>
                  <span className="text-small font-normal text-muted">
                    {formatRelative(resolution.resolved_at, now)} by {name(resolution.resolved_by)}
                  </span>
                </p>
                {resolution.writeup_md ? (
                  <div className="mt-3">
                    <Markdown>{resolution.writeup_md}</Markdown>
                  </div>
                ) : null}
                {payouts.length ? (
                  <p className="mt-3 text-small">
                    <span className="font-semibold">Paid out:</span>{" "}
                    {payouts.map((p, i) => (
                      <span key={p.userId}>
                        {i ? " · " : ""}
                        {name(p.userId)} <span className="num font-semibold text-delta-up">+{formatTokens(p.amount)}</span>
                      </span>
                    ))}
                  </p>
                ) : null}
                {evidence.length ? (
                  <div className="mt-4">
                    <h3 className="mb-2 text-label font-semibold text-muted">Evidence</h3>
                    <EvidenceList items={evidence} />
                  </div>
                ) : null}
              </section>
            ) : null}
            {market.status === "cancelled" ? (
              <section className="rounded-card border border-line bg-surface-2 p-4 text-small">
                <p className="font-semibold">Cancelled — everyone&apos;s net cost was refunded.</p>
                {market.cancel_reason ? <p className="mt-1 text-muted">{market.cancel_reason}</p> : null}
              </section>
            ) : null}

            <section>
              <div className="flex items-baseline gap-3">
                {winner ? (
                  <>
                    <span className="heading text-display-2">{winner.label}</span>
                    <span className="text-small text-muted">won · chart shows trading until settlement</span>
                  </>
                ) : (
                  <>
                    <span className="num text-display-2 font-semibold">{formatChance(outs.length === 2 ? ps[0] : ps[lead])}</span>
                    <span className="text-small text-muted">{outs.length === 2 ? `chance of ${outs[0]?.label}` : `${outs[lead]?.label} leads`}</span>
                  </>
                )}
              </div>
              <div className="mt-3">
                <PriceChart outcomes={outs} b={market.b} trades={trades} start={market.created_at} now={now} />
              </div>
            </section>

            {outs.length > 2 ? (
              <section>
                <h3 className="text-small font-semibold">Outcomes</h3>
                <ul className="mt-2 divide-y divide-line rounded-card border border-line bg-surface">
                  {outs.map((o, i) => (
                    <li key={o.id} className="flex items-center gap-3 px-4 py-2.5 text-small">
                      <span className="flex-1">{o.label}</span>
                      <span className="num font-semibold">{formatChance(ps[i])}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {market.status === "open" && holders.some((h) => h.rows.length) ? (
              <section>
                <h3 className="text-small font-semibold">Who&apos;s holding</h3>
                <div className={`mt-2 grid gap-3 ${outs.length === 2 ? "sm:grid-cols-2" : ""}`}>
                  {holders
                    .filter((h) => h.rows.length)
                    .map((h) => (
                      <div key={h.outcome.id} className="rounded-card border border-line bg-surface p-3 text-small">
                        <p className={`text-label font-semibold ${outs.length === 2 ? (h.outcome.position === 1 ? "text-market-no" : "text-market-yes") : "text-ink"}`}>
                          {h.outcome.label}
                        </p>
                        <ul className="mt-1.5 space-y-1">
                          {h.rows.map((r) => (
                            <li key={r.userId} className={`flex justify-between gap-2 ${r.userId === me.userId ? "font-semibold" : ""}`}>
                              <span className="truncate">{name(r.userId)}</span>
                              <span className="num text-muted">{formatShares(r.shares)} sh</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                </div>
              </section>
            ) : null}

            {market.description ? (
              <section>
                <h3 className="text-small font-semibold">Rules</h3>
                <p className="mt-1 whitespace-pre-wrap text-small text-muted">{market.description}</p>
              </section>
            ) : null}

            <section>
              <h3 className="text-small font-semibold">Activity</h3>
              {trades.length ? (
                <ul className="mt-2 divide-y divide-line rounded-card border border-line bg-surface">
                  {trades.slice(0, 30).map((t) => {
                    const o = state.outcomes[t.outcome_id];
                    return (
                      <li key={t.id} className="flex items-baseline gap-2 px-4 py-2 text-small">
                        <span className="min-w-0 flex-1">
                          <span className="font-medium">{name(t.user_id)}</span>{" "}
                          <span className="text-muted">{t.side === "buy" ? "bought" : "sold"}</span>{" "}
                          <span className="num">{formatShares(t.qty)}</span>{" "}
                          <span className={outs.length === 2 ? (o?.position === 1 ? "text-market-no" : "text-market-yes") : "font-medium text-ink"}>
                            {o?.label}
                          </span>
                        </span>
                        <span className="num shrink-0 text-muted">{formatTokens(Math.abs(t.cost))}</span>
                        <span className="hidden w-20 shrink-0 text-right text-caption text-muted sm:block">{formatRelative(t.created_at, now)}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-2 text-small text-muted">No trades yet — you could set the first price.</p>
              )}
            </section>
          </div>

          <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <TradePanel
              market={market}
              outcomes={outs}
              prices={ps}
              held={held}
              balance={me.balance}
              initialOutcomeId={initialOutcomeId}
              now={now}
              onTradeStart={onTradeStart}
              onTradeFailed={onTradeFailed}
              onTraded={onTraded}
            />
            {canResolve && market.status === "open" ? (
              <Link
                href={`/j/${jollyId}/m/${market.id}/resolve`}
                className="block rounded-card border border-line bg-surface p-4 text-small font-semibold hover:bg-surface-2"
              >
                Resolve or cancel this market →
                <span className="mt-0.5 block text-caption font-normal text-muted">You can settle it as the {"Jolly's creator or the market's author"}.</span>
              </Link>
            ) : null}
            {myPositions.length ? (
              <section className="rounded-card border border-line bg-surface p-4 text-small">
                <h3 className="font-semibold">Your position</h3>
                <ul className="mt-2 space-y-1.5">
                  {myPositions.map((r) => (
                    <li key={r.o.id} className="flex justify-between gap-2">
                      <span>
                        <span className="num">{formatShares(r.shares)}</span> {r.o.label}
                        <span className="text-muted"> @ {r.avg.toFixed(2)}</span>
                      </span>
                      <span className="num text-muted">worth {formatTokens(r.shares * r.p)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
