import { prices as lmsrPrices } from "@shared/lmsr";

/** Client-side model of one Jolly's market board, kept live by Realtime (see components/board). */

export interface Market {
  id: string;
  title: string;
  description: string;
  status: "open" | "resolved" | "cancelled";
  b: number;
  close_time: string | null;
  created_at: string;
  creator_id: string;
  version: number;
  resolved_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
}

export interface Outcome {
  id: string;
  market_id: string;
  label: string;
  position: number;
  q: number;
  initial_q: number;
}

export interface Trade {
  id: string;
  market_id: string;
  outcome_id: string;
  user_id: string;
  side: "buy" | "sell";
  qty: number;
  cost: number;
  created_at: string;
}

export interface Position {
  user_id: string;
  outcome_id: string;
  market_id: string;
  shares: number;
  avg_cost: number;
}

export interface Member {
  userId: string;
  username: string;
  displayName: string | null;
  role: "owner" | "member";
  accountId: string;
  balance: number;
}

export interface Resolution {
  market_id: string;
  winning_outcome_id: string;
  writeup_md: string;
  resolved_by: string;
  resolved_at: string;
}

export interface BoardState {
  markets: Record<string, Market>;
  outcomes: Record<string, Outcome>;
  /** Newest first. */
  trades: Trade[];
  /** Keyed by `${user_id}:${outcome_id}`. */
  positions: Record<string, Position>;
  members: Record<string, Member>;
  resolutions: Record<string, Resolution>;
}

export type BoardEvent =
  | { table: "markets"; row: Market }
  | { table: "outcomes"; row: Outcome }
  | { table: "trades"; row: Trade }
  | { table: "positions"; row: Position }
  | { table: "accounts"; row: { id: string; balance: number } }
  | { table: "resolutions"; row: Resolution }
  | { table: "members"; rows: Member[] };

const byId = <T extends { id: string }>(rows: T[]) => Object.fromEntries(rows.map((r) => [r.id, r]));
const posKey = (p: { user_id: string; outcome_id: string }) => `${p.user_id}:${p.outcome_id}`;

export function initBoard(data: {
  markets: Market[];
  outcomes: Outcome[];
  trades: Trade[];
  positions: Position[];
  members: Member[];
  resolutions: Resolution[];
}): BoardState {
  return {
    markets: byId(data.markets),
    outcomes: byId(data.outcomes),
    trades: [...data.trades].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    positions: Object.fromEntries(data.positions.map((p) => [posKey(p), p])),
    members: Object.fromEntries(data.members.map((m) => [m.userId, m])),
    resolutions: Object.fromEntries(data.resolutions.map((r) => [r.market_id, r])),
  };
}

/** Applies one Realtime change (or a local refetch) idempotently. */
export function boardReducer(state: BoardState, e: BoardEvent): BoardState {
  switch (e.table) {
    case "markets":
      return { ...state, markets: { ...state.markets, [e.row.id]: e.row } };
    case "outcomes":
      return { ...state, outcomes: { ...state.outcomes, [e.row.id]: e.row } };
    case "trades":
      if (state.trades.some((t) => t.id === e.row.id)) return state;
      return { ...state, trades: [e.row, ...state.trades].sort((a, b) => b.created_at.localeCompare(a.created_at)) };
    case "positions":
      return { ...state, positions: { ...state.positions, [posKey(e.row)]: e.row } };
    case "accounts": {
      const member = Object.values(state.members).find((m) => m.accountId === e.row.id);
      if (!member || member.balance === e.row.balance) return state;
      return { ...state, members: { ...state.members, [member.userId]: { ...member, balance: e.row.balance } } };
    }
    case "resolutions":
      return { ...state, resolutions: { ...state.resolutions, [e.row.market_id]: e.row } };
    case "members":
      return { ...state, members: Object.fromEntries(e.rows.map((m) => [m.userId, m])) };
  }
}

export function outcomesOf(state: BoardState, marketId: string): Outcome[] {
  return Object.values(state.outcomes)
    .filter((o) => o.market_id === marketId)
    .sort((a, b) => a.position - b.position);
}

/** Current prices by outcome position. Resolved markets pin the winner at 1 (PRD §8). */
export function marketPrices(state: BoardState, marketId: string): number[] {
  const market = state.markets[marketId];
  const outs = outcomesOf(state, marketId);
  const resolution = state.resolutions[marketId];
  if (market?.status === "resolved" && resolution) {
    return outs.map((o) => (o.id === resolution.winning_outcome_id ? 1 : 0));
  }
  if (!market || outs.length < 2) return outs.map(() => 0);
  return lmsrPrices(
    outs.map((o) => o.q),
    market.b,
  );
}

export function marketVolume(state: BoardState, marketId: string): number {
  return state.trades.reduce((s, t) => (t.market_id === marketId ? s + Math.abs(t.cost) : s), 0);
}

export function tradesOf(state: BoardState, marketId: string): Trade[] {
  return state.trades.filter((t) => t.market_id === marketId);
}

/** A user's shares per outcome position in a market (0 where none). */
export function holdings(state: BoardState, marketId: string, userId: string): number[] {
  return outcomesOf(state, marketId).map((o) => state.positions[`${userId}:${o.id}`]?.shares ?? 0);
}

export function isTradable(market: Market, now: Date = new Date()): boolean {
  return market.status === "open" && (!market.close_time || new Date(market.close_time) > now);
}

/** Balance plus mark-to-market value of open positions. */
export function netWorth(state: BoardState, userId: string): number {
  const member = state.members[userId];
  let value = member?.balance ?? 0;
  const priceCache = new Map<string, number[]>();
  for (const p of Object.values(state.positions)) {
    if (p.user_id !== userId || p.shares <= 0) continue;
    const market = state.markets[p.market_id];
    if (!market || market.status !== "open") continue;
    if (!priceCache.has(p.market_id)) priceCache.set(p.market_id, marketPrices(state, p.market_id));
    const outcome = state.outcomes[p.outcome_id];
    value += p.shares * (priceCache.get(p.market_id)![outcome?.position ?? 0] ?? 0);
  }
  return value;
}
