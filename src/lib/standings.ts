import { prices } from "@shared/lmsr";
import { identityName } from "./identity";

/**
 * Standings: who is winning a Jolly (PLAN.md "Feature: Standings", ADR-019).
 * Net worth = cash + open positions marked to the market's current LMSR price.
 * Everything is derived from rows members can already read (RLS); nothing is stored.
 */

export interface StandingsMember {
  userId: string;
  username: string;
  displayName: string | null;
  accountId: string;
  balance: number;
}

export interface StandingsMarket {
  id: string;
  b: number;
  status: "open" | "resolved" | "cancelled";
  resolved_at: string | null;
  cancelled_at: string | null;
}

export interface StandingsOutcome {
  id: string;
  market_id: string;
  position: number;
  q: number;
  initial_q: number;
}

export interface StandingsPosition {
  user_id: string;
  outcome_id: string;
  market_id: string;
  shares: number;
}

export interface StandingsTrade {
  market_id: string;
  outcome_id: string;
  user_id: string;
  side: "buy" | "sell";
  qty: number;
  created_at: string;
}

export interface StandingsLedgerEntry {
  account_id: string;
  amount: number;
  created_at: string;
}

export interface StandingsResolution {
  market_id: string;
  winning_outcome_id: string;
  resolved_at: string;
}

export interface Standing {
  userId: string;
  username: string;
  displayName: string | null;
  /** Competition ranking: ties share a rank (1, 2, 2, 4). */
  rank: number;
  netWorth: number;
  cash: number;
  positionsValue: number;
  /** Net worth vs the Jolly's starting balance, as a fraction (0.12 = +12%). */
  returnPct: number;
}

/** Ranks by net worth (desc); equal net worth (to the cent) shares a rank; ties list by display name. */
export function rankStandings<T extends { netWorth: number; username: string; displayName?: string | null }>(rows: T[]): (T & { rank: number })[] {
  const sorted = [...rows].sort(
    (a, b) => cents(b.netWorth) - cents(a.netWorth) || identityName(a).localeCompare(identityName(b)) || a.username.localeCompare(b.username),
  );
  let rank = 0;
  return sorted.map((r, i) => {
    if (i === 0 || cents(r.netWorth) !== cents(sorted[i - 1].netWorth)) rank = i + 1;
    return { ...r, rank };
  });
}

const cents = (x: number) => Math.round(x * 100);

function outcomesByMarket(outcomes: StandingsOutcome[]): Map<string, StandingsOutcome[]> {
  const m = new Map<string, StandingsOutcome[]>();
  for (const o of outcomes) m.set(o.market_id, [...(m.get(o.market_id) ?? []), o]);
  for (const list of m.values()) list.sort((a, b) => a.position - b.position);
  return m;
}

/** Live standings from current balances, positions and outcome q (what the board shows). */
export function currentStandings(input: {
  startingBalance: number;
  members: StandingsMember[];
  markets: StandingsMarket[];
  outcomes: StandingsOutcome[];
  positions: StandingsPosition[];
}): Standing[] {
  const byMarket = outcomesByMarket(input.outcomes);
  const marketById = new Map(input.markets.map((m) => [m.id, m]));
  const priceOf = new Map<string, number>();
  for (const [marketId, outs] of byMarket) {
    const market = marketById.get(marketId);
    if (!market || market.status !== "open" || outs.length < 2) continue;
    const ps = prices(
      outs.map((o) => o.q),
      market.b,
    );
    outs.forEach((o, i) => priceOf.set(o.id, ps[i]));
  }
  const value = new Map<string, number>();
  for (const p of input.positions) {
    const price = priceOf.get(p.outcome_id);
    if (price === undefined || p.shares <= 0) continue;
    value.set(p.user_id, (value.get(p.user_id) ?? 0) + p.shares * price);
  }
  return rankStandings(
    input.members.map((m) => {
      const positionsValue = value.get(m.userId) ?? 0;
      const netWorth = m.balance + positionsValue;
      return {
        userId: m.userId,
        username: m.username,
        displayName: m.displayName,
        netWorth,
        cash: m.balance,
        positionsValue,
        returnPct: netWorth / input.startingBalance - 1,
      };
    }),
  );
}

export interface HistoryInput {
  startingBalance: number;
  members: StandingsMember[];
  markets: StandingsMarket[];
  outcomes: StandingsOutcome[];
  trades: StandingsTrade[];
  ledger: StandingsLedgerEntry[];
}

/**
 * Standings as they were at `at`, replayed from the ledger (cash) and the trade tape (positions, prices).
 * Members whose first ledger entry (the join grant) is after `at` weren't in the Jolly yet and are omitted.
 */
export function standingsAt(input: HistoryInput, at: Date): Standing[] {
  const t = at.getTime();
  const before = (iso: string) => new Date(iso).getTime() <= t;
  const settledBy = (m: StandingsMarket) => {
    const end = m.resolved_at ?? m.cancelled_at;
    return end !== null && before(end);
  };

  const cash = new Map<string, number>();
  for (const e of input.ledger) {
    if (before(e.created_at)) cash.set(e.account_id, (cash.get(e.account_id) ?? 0) + e.amount);
  }

  const byMarket = outcomesByMarket(input.outcomes);
  const q = new Map<string, number>(input.outcomes.map((o) => [o.id, o.initial_q]));
  const shares = new Map<string, number>();
  for (const tr of input.trades) {
    if (!before(tr.created_at)) continue;
    const d = tr.side === "buy" ? tr.qty : -tr.qty;
    q.set(tr.outcome_id, (q.get(tr.outcome_id) ?? 0) + d);
    const key = `${tr.user_id}:${tr.outcome_id}`;
    shares.set(key, (shares.get(key) ?? 0) + d);
  }

  const priceOf = new Map<string, number>();
  for (const m of input.markets) {
    const outs = byMarket.get(m.id);
    if (!outs || outs.length < 2 || settledBy(m)) continue;
    const ps = prices(
      outs.map((o) => q.get(o.id) ?? o.initial_q),
      m.b,
    );
    outs.forEach((o, i) => priceOf.set(o.id, ps[i]));
  }

  const rows = input.members.flatMap((m) => {
    if (!cash.has(m.accountId)) return [];
    let positionsValue = 0;
    for (const [outcomeId, price] of priceOf) {
      const s = shares.get(`${m.userId}:${outcomeId}`) ?? 0;
      if (s > 0) positionsValue += s * price;
    }
    const c = cash.get(m.accountId)!;
    const netWorth = c + positionsValue;
    return [
      {
        userId: m.userId,
        username: m.username,
        displayName: m.displayName,
        netWorth,
        cash: c,
        positionsValue,
        returnPct: netWorth / input.startingBalance - 1,
      },
    ];
  });
  return rankStandings(rows);
}

/** Positive = moved up (e.g. #4 → #2 is +2). Members who weren't ranked before have no movement. */
export function rankMovement(now: Standing[], before: Standing[]): Record<string, number> {
  const prev = new Map(before.map((s) => [s.userId, s.rank]));
  return Object.fromEntries(now.flatMap((s) => (prev.has(s.userId) ? [[s.userId, prev.get(s.userId)! - s.rank]] : [])));
}

/** Net worth per member sampled at `samples` evenly spaced instants from `from` to `to` (for sparklines). */
export function netWorthSeries(input: HistoryInput, from: Date, to: Date, samples = 24): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  const span = Math.max(to.getTime() - from.getTime(), 1);
  for (let i = 0; i < samples; i++) {
    const at = new Date(from.getTime() + (span * i) / Math.max(samples - 1, 1));
    const byUser = new Map(standingsAt(input, at).map((s) => [s.userId, s.netWorth]));
    for (const m of input.members) {
      const v = byUser.get(m.userId);
      if (v !== undefined) (out[m.userId] ??= []).push(v);
    }
  }
  return out;
}

/**
 * "Calls": resolved markets a member traded before resolution; right when they held winning shares
 * at resolution time.
 */
export function callRecord(
  trades: StandingsTrade[],
  resolutions: StandingsResolution[],
): Record<string, { right: number; total: number }> {
  const out: Record<string, { right: number; total: number }> = {};
  for (const r of resolutions) {
    const end = new Date(r.resolved_at).getTime();
    const traded = new Set<string>();
    const winning = new Map<string, number>();
    for (const t of trades) {
      if (t.market_id !== r.market_id || new Date(t.created_at).getTime() > end) continue;
      traded.add(t.user_id);
      if (t.outcome_id === r.winning_outcome_id) {
        winning.set(t.user_id, (winning.get(t.user_id) ?? 0) + (t.side === "buy" ? t.qty : -t.qty));
      }
    }
    for (const u of traded) {
      const rec = (out[u] ??= { right: 0, total: 0 });
      rec.total++;
      if ((winning.get(u) ?? 0) > 0.005) rec.right++;
    }
  }
  return out;
}

/** Gap to the next rank up, for "4.10 behind @theo" nudges. Null for the leader (or co-leaders). */
export function gapToNext(standings: Standing[], userId: string): { amount: number; ahead: Standing } | null {
  const me = standings.find((s) => s.userId === userId);
  if (!me || me.rank === 1) return null;
  const ahead = [...standings].reverse().find((s) => s.rank < me.rank);
  return ahead ? { amount: ahead.netWorth - me.netWorth, ahead } : null;
}
