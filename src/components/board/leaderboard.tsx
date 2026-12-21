"use client";

import Link from "next/link";
import { StandingsRow } from "@/components/standings-row";
import { Card } from "@/components/ui";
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
    <StandingsRow
      key={s.userId}
      rank={s.rank}
      name={identityName(s)}
      tag={s.userId === creatorId ? "creator" : undefined}
      movement={prevRanks[s.userId] === undefined ? "new" : prevRanks[s.userId] - s.rank}
      netWorth={s.netWorth}
      me={s.userId === meId}
      title={`Cash ${formatTokens(s.cash)} · in play ${formatTokens(s.positionsValue)}`}
    />
  );
  return (
    <Card as="section" className="p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="heading text-title">Standings</h2>
        <span className="text-caption text-muted">Net worth · 24h</span>
      </div>
      <ol className="mt-3 space-y-0.5">
        {top.map(row)}
        {showMe ? (
          <>
            <li aria-hidden className="px-2 text-caption text-muted">
              ⋯
            </li>
            {row(me)}
          </>
        ) : null}
      </ol>
      <div className="mt-3 flex items-center justify-between text-small">
        <Link href={`/j/${jollyId}/standings`} className="font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
          Full standings
        </Link>
        {meId === creatorId ? (
          <Link href={`/j/${jollyId}/members`} className="text-muted underline decoration-line underline-offset-4 hover:decoration-ink">
            Invite people
          </Link>
        ) : null}
      </div>
    </Card>
  );
}
