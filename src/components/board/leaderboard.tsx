"use client";

import Link from "next/link";
import { Movement } from "@/components/sparkline";
import { formatTokens } from "@/lib/format";
import { identityName } from "@/lib/identity";
import type { Standing } from "@/lib/standings";

export function Leaderboard({
  standings,
  prevRanks,
  meId,
  creatorId,
  jollyId,
}: {
  standings: Standing[];
  /** Rank 24 hours ago per member; movement = that rank − live rank. */
  prevRanks: Record<string, number>;
  meId: string;
  creatorId: string;
  jollyId: string;
}) {
  const top = standings.slice(0, 8);
  const me = standings.find((s) => s.userId === meId);
  const showMe = me && !top.some((s) => s.userId === meId);
  const row = (s: Standing) => (
    <li key={s.userId} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${s.userId === meId ? "bg-surface-2 font-semibold" : ""}`}>
      <span className={`num w-5 text-right text-xs ${s.rank === 1 ? "text-gold" : "text-muted"}`}>{s.rank === 1 ? "✦" : s.rank}</span>
      <span className="min-w-0 flex-1 truncate">
        {identityName(s)}
        {s.userId === creatorId ? <span className="ml-1 text-xs font-normal text-muted">creator</span> : null}
      </span>
      <span className="w-6 text-right">
        <Movement delta={prevRanks[s.userId] === undefined ? undefined : prevRanks[s.userId] - s.rank} />
      </span>
      <span className="num w-16 text-right" title={`Cash ${formatTokens(s.cash)} · in play ${formatTokens(s.positionsValue)}`}>
        {formatTokens(s.netWorth)}
      </span>
    </li>
  );
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg font-semibold">Standings</h2>
        <span className="text-xs text-muted">net worth · 24h</span>
      </div>
      <ol className="mt-3 space-y-1">
        {top.map(row)}
        {showMe ? (
          <>
            <li aria-hidden className="px-2 text-xs text-muted">
              ⋯
            </li>
            {row(me)}
          </>
        ) : null}
      </ol>
      <div className="mt-3 flex items-center justify-between text-sm">
        <Link href={`/j/${jollyId}/standings`} className="font-semibold text-pine underline">
          Full standings
        </Link>
        {meId === creatorId ? (
          <Link href={`/j/${jollyId}/members`} className="text-muted underline">
            Invite people
          </Link>
        ) : null}
      </div>
    </section>
  );
}
