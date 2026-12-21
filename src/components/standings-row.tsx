import type { ReactNode } from "react";
import { Shard } from "@/components/shard";
import { Movement } from "@/components/sparkline";
import { Avatar } from "@/components/ui";
import { formatReturn, formatTokens } from "@/lib/format";

/** Rank number; the leader gets the shard badge. */
export function RankMark({ rank }: { rank: number }) {
  if (rank !== 1) return <span className="num">{rank}</span>;
  return (
    <span className="inline-flex items-center gap-0.5 font-semibold text-gold-ink">
      <Shard className="h-2.5 w-3" />
      <span className="num">1</span>
    </span>
  );
}

/** Return since the start, in delta colors. */
export function ReturnPct({ value, className = "" }: { value: number; className?: string }) {
  return <span className={`num ${value >= 0 ? "text-delta-up" : "text-delta-down"} ${className}`}>{formatReturn(value)}</span>;
}

/** One member in a ranked list: the board sidebar, the home-page sample, /design. */
export function StandingsRow({
  rank,
  name,
  tag,
  movement,
  netWorth,
  returnPct,
  me = false,
  avatar = false,
  title,
}: {
  rank: number;
  name: string;
  /** "creator", "you": small muted suffix. */
  tag?: ReactNode;
  /** Rank change since the comparison point; "new" for members who weren't ranked then. Omit to hide the column. */
  movement?: number | "new";
  netWorth: number;
  /** Fraction, e.g. 0.428 for +42.8%. Omit to hide the column. */
  returnPct?: number;
  me?: boolean;
  avatar?: boolean;
  title?: string;
}) {
  return (
    <li className={`flex min-h-11 items-center gap-2 rounded-control px-2 py-1.5 text-small ${me ? "bg-surface-2 font-semibold" : ""}`}>
      <span className="w-7 shrink-0 text-center text-muted">
        <RankMark rank={rank} />
      </span>
      {avatar ? (
        <span className="hidden shrink-0 sm:block">
          <Avatar name={name} />
        </span>
      ) : null}
      <span className="min-w-0 flex-1 truncate">
        {name}
        {tag ? <span className="ml-1 text-caption font-normal text-muted">{tag}</span> : null}
      </span>
      {movement !== undefined ? (
        <span className="w-7 shrink-0 text-right">
          <Movement delta={movement === "new" ? undefined : movement} />
        </span>
      ) : null}
      <span className="num w-16 shrink-0 text-right font-semibold" title={title}>
        {formatTokens(netWorth)}
      </span>
      {returnPct !== undefined ? <ReturnPct value={returnPct} className="w-14 shrink-0 text-right text-caption font-semibold" /> : null}
    </li>
  );
}
