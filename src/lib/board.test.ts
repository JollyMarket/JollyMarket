import { describe, expect, it } from "vitest";
import { prices } from "@shared/lmsr";
import { boardReducer, boardStandings, holdings, initBoard, isTradable, marketPrices, marketVolume, outcomesOf, type Market } from "./board";

const worth = (s: ReturnType<typeof seed>, u: string) => boardStandings(s, 100).find((x) => x.userId === u)!.netWorth;

const market = (over: Partial<Market> = {}): Market => ({
  id: "m1",
  title: "Snow?",
  description: "",
  status: "open",
  b: 25,
  close_time: null,
  created_at: "2026-12-01T00:00:00Z",
  creator_id: "u1",
  version: 0,
  resolved_at: null,
  cancelled_at: null,
  cancel_reason: null,
  ...over,
});

const seed = () =>
  initBoard({
    markets: [market()],
    outcomes: [
      { id: "no", market_id: "m1", label: "No", position: 1, q: 0, initial_q: 0 },
      { id: "yes", market_id: "m1", label: "Yes", position: 0, q: 10, initial_q: 0 },
    ],
    trades: [
      { id: "t1", market_id: "m1", outcome_id: "yes", user_id: "u2", side: "buy", qty: 10, cost: 5.5, created_at: "2026-12-02T00:00:00Z" },
    ],
    positions: [{ user_id: "u2", outcome_id: "yes", market_id: "m1", shares: 10, avg_cost: 0.55 }],
    members: [
      { userId: "u1", username: "owner", displayName: null, role: "owner", accountId: "a1", balance: 100 },
      { userId: "u2", username: "alice", displayName: "Alice", role: "member", accountId: "a2", balance: 94.5 },
    ],
    resolutions: [],
  });

describe("board selectors", () => {
  it("orders outcomes by position and prices them from q", () => {
    const s = seed();
    expect(outcomesOf(s, "m1").map((o) => o.label)).toEqual(["Yes", "No"]);
    expect(marketPrices(s, "m1")).toEqual(prices([10, 0], 25));
    expect(holdings(s, "m1", "u2")).toEqual([10, 0]);
    expect(holdings(s, "m1", "u1")).toEqual([0, 0]);
    expect(marketVolume(s, "m1")).toBe(5.5);
  });

  it("net worth marks open positions to market", () => {
    const s = seed();
    expect(worth(s, "u2")).toBeCloseTo(94.5 + 10 * prices([10, 0], 25)[0], 10);
    expect(worth(s, "u1")).toBe(100);
    expect(boardStandings(s, 100).map((x) => x.userId)).toEqual(["u2", "u1"]);
  });

  it("resolved markets pin the winner at 1 and drop out of net worth", () => {
    let s = seed();
    s = boardReducer(s, { table: "markets", row: market({ status: "resolved" }) });
    s = boardReducer(s, {
      table: "resolutions",
      row: { market_id: "m1", winning_outcome_id: "yes", writeup_md: "", resolved_by: "u1", resolved_at: "2026-12-03T00:00:00Z", agent_key_id: null },
    });
    expect(marketPrices(s, "m1")).toEqual([1, 0]);
    expect(worth(s, "u2")).toBe(94.5);
  });

  it("isTradable respects status and close time", () => {
    const now = new Date("2026-12-10T00:00:00Z");
    expect(isTradable(market(), now)).toBe(true);
    expect(isTradable(market({ close_time: "2026-12-09T00:00:00Z" }), now)).toBe(false);
    expect(isTradable(market({ close_time: "2026-12-11T00:00:00Z" }), now)).toBe(true);
    expect(isTradable(market({ status: "cancelled" }), now)).toBe(false);
  });
});

describe("boardReducer (Realtime events)", () => {
  it("dedupes trades and keeps newest first", () => {
    let s = seed();
    const t2 = { id: "t2", market_id: "m1", outcome_id: "no", user_id: "u1", side: "buy" as const, qty: 3, cost: 1.2, created_at: "2026-12-04T00:00:00Z" };
    s = boardReducer(s, { table: "trades", row: t2 });
    const again = boardReducer(s, { table: "trades", row: t2 });
    expect(again).toBe(s);
    expect(s.trades.map((t) => t.id)).toEqual(["t2", "t1"]);
  });

  it("maps account balance updates onto members, ignoring unknown accounts and no-ops", () => {
    const s = seed();
    const next = boardReducer(s, { table: "accounts", row: { id: "a2", balance: 80 } });
    expect(next.members.u2.balance).toBe(80);
    expect(boardReducer(s, { table: "accounts", row: { id: "market-acct", balance: 3 } })).toBe(s);
    expect(boardReducer(s, { table: "accounts", row: { id: "a2", balance: 94.5 } })).toBe(s);
  });

  it("upserts outcomes and positions", () => {
    let s = seed();
    s = boardReducer(s, { table: "outcomes", row: { id: "yes", market_id: "m1", label: "Yes", position: 0, q: 20, initial_q: 0 } });
    s = boardReducer(s, { table: "positions", row: { user_id: "u2", outcome_id: "yes", market_id: "m1", shares: 0, avg_cost: 0 } });
    expect(marketPrices(s, "m1")[0]).toBeCloseTo(prices([20, 0], 25)[0], 12);
    expect(holdings(s, "m1", "u2")).toEqual([0, 0]);
  });

  it("replaces the member list", () => {
    const s = boardReducer(seed(), {
      table: "members",
      rows: [{ userId: "u3", username: "bob", displayName: null, role: "member", accountId: "a3", balance: 100 }],
    });
    expect(Object.keys(s.members)).toEqual(["u3"]);
  });
});
