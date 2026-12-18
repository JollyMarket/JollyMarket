"use client";

import Link from "next/link";
import { formatTokens } from "@/lib/format";
import { netWorth, type BoardState } from "@/lib/board";

export function Leaderboard({ state, meId, creatorId, jollyId }: { state: BoardState; meId: string; creatorId: string; jollyId: string }) {
  const rows = Object.values(state.members)
    .map((m) => ({ ...m, worth: netWorth(state, m.userId) }))
    .sort((a, b) => b.worth - a.worth);
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg font-semibold">Leaderboard</h2>
        <span className="text-xs text-muted">net worth</span>
      </div>
      <ol className="mt-3 space-y-1">
        {rows.map((m, i) => (
          <li
            key={m.userId}
            className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${m.userId === meId ? "bg-surface-2 font-semibold" : ""}`}
          >
            <span className={`num w-5 text-right text-xs ${i === 0 ? "text-gold" : "text-muted"}`}>{i === 0 ? "✦" : i + 1}</span>
            <span className="min-w-0 flex-1 truncate">
              {m.displayName || m.username}
              {m.userId === creatorId ? <span className="ml-1 text-xs font-normal text-muted">creator</span> : null}
            </span>
            <span className="num" title={`Cash ${formatTokens(m.balance)}`}>
              {formatTokens(m.worth)}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-muted">Cash plus open positions at current prices.</p>
      {meId === creatorId ? (
        <Link href={`/j/${jollyId}/members`} className="mt-3 inline-block text-sm font-semibold text-pine underline">
          Invite people
        </Link>
      ) : null}
    </section>
  );
}
