import { describe, expect, it } from "vitest";
import { prices, quoteBuy } from "@shared/lmsr";
import {
  callRecord,
  currentStandings,
  gapToNext,
  netWorthSeries,
  rankMovement,
  rankStandings,
  standingsAt,
  type HistoryInput,
  type StandingsMember,
} from "./standings";

const member = (userId: string, username: string, balance: number, accountId = `a-${userId}`): StandingsMember => ({
  userId,
  username,
  displayName: null,
  accountId,
  balance,
});

describe("rankStandings", () => {
  it("uses competition ranking with ties to the cent and username order when display names are absent", () => {
    const r = rankStandings([
      { username: "cara", netWorth: 90 },
      { username: "abe", netWorth: 110.004 },
      { username: "bo", netWorth: 110.001 },
      { username: "dan", netWorth: 80 },
    ]);
    expect(r.map((x) => [x.username, x.rank])).toEqual([
      ["abe", 1],
      ["bo", 1],
      ["cara", 3],
      ["dan", 4],
    ]);
  });

  it("orders tied rows by display name, with usernames breaking duplicate-name ties", () => {
    const r = rankStandings([
      { username: "aaa", displayName: "Zed", netWorth: 100 },
      { username: "zzz", displayName: "Dario A.", netWorth: 100 },
      { username: "mmm", displayName: "Dario A.", netWorth: 100 },
    ]);
    expect(r.map((x) => x.username)).toEqual(["mmm", "zzz", "aaa"]);
  });
});

describe("currentStandings", () => {
  it("marks open positions to market and ignores settled markets", () => {
    const q = [10, 0];
    const s = currentStandings({
      startingBalance: 100,
      members: [member("u1", "alice", 80), member("u2", "bob", 95)],
      markets: [
        { id: "m1", b: 25, status: "open", resolved_at: null, cancelled_at: null },
        { id: "m2", b: 25, status: "resolved", resolved_at: "2026-12-02T00:00:00Z", cancelled_at: null },
      ],
      outcomes: [
        { id: "y", market_id: "m1", position: 0, q: q[0], initial_q: 0 },
        { id: "n", market_id: "m1", position: 1, q: q[1], initial_q: 0 },
        { id: "y2", market_id: "m2", position: 0, q: 5, initial_q: 0 },
        { id: "n2", market_id: "m2", position: 1, q: 0, initial_q: 0 },
      ],
      positions: [
        { user_id: "u1", outcome_id: "y", market_id: "m1", shares: 30 },
        { user_id: "u2", outcome_id: "y2", market_id: "m2", shares: 50 },
      ],
    });
    const alice = s.find((x) => x.userId === "u1")!;
    expect(alice.positionsValue).toBeCloseTo(30 * prices(q, 25)[0], 10);
    expect(alice.netWorth).toBeCloseTo(80 + 30 * prices(q, 25)[0], 10);
    expect(alice.returnPct).toBeCloseTo(alice.netWorth / 100 - 1, 12);
    expect(s.find((x) => x.userId === "u2")!.positionsValue).toBe(0);
    expect(s[0].userId).toBe(alice.netWorth > 95 ? "u1" : "u2");
  });
});

/** A two-member Jolly with one market: alice buys YES early, bob buys NO later, YES resolves. */
function scenario(): HistoryInput & { resolvedAt: string } {
  const q0 = [0, 0];
  const a = quoteBuy(q0, 25, 0, 20);
  const b = quoteBuy(a.q, 25, 1, 10);
  return {
    startingBalance: 100,
    resolvedAt: "2026-12-05T00:00:00Z",
    members: [member("u1", "alice", 0), member("u2", "bob", 0)],
    markets: [{ id: "m1", b: 25, status: "resolved", resolved_at: "2026-12-05T00:00:00Z", cancelled_at: null }],
    outcomes: [
      { id: "y", market_id: "m1", position: 0, q: b.q[0], initial_q: 0 },
      { id: "n", market_id: "m1", position: 1, q: b.q[1], initial_q: 0 },
    ],
    trades: [
      { market_id: "m1", outcome_id: "y", user_id: "u1", side: "buy", qty: a.shares, created_at: "2026-12-02T00:00:00Z" },
      { market_id: "m1", outcome_id: "n", user_id: "u2", side: "buy", qty: b.shares, created_at: "2026-12-03T00:00:00Z" },
    ],
    ledger: [
      { account_id: "a-u1", amount: 100, created_at: "2026-12-01T00:00:00Z" },
      { account_id: "a-u2", amount: 100, created_at: "2026-12-01T12:00:00Z" },
      { account_id: "a-u1", amount: -20, created_at: "2026-12-02T00:00:00Z" },
      { account_id: "a-u2", amount: -10, created_at: "2026-12-03T00:00:00Z" },
      { account_id: "a-u1", amount: Math.round(a.shares * 100) / 100, created_at: "2026-12-05T00:00:00Z" },
    ],
  };
}

describe("standingsAt (replay)", () => {
  it("omits members who hadn't joined yet", () => {
    const s = standingsAt(scenario(), new Date("2026-12-01T06:00:00Z"));
    expect(s.map((x) => x.userId)).toEqual(["u1"]);
    expect(s[0].netWorth).toBe(100);
  });

  it("values positions at the replayed price of that moment", () => {
    const d = scenario();
    const mid = standingsAt(d, new Date("2026-12-02T12:00:00Z"));
    const alice = mid.find((x) => x.userId === "u1")!;
    const yesPrice = prices([d.trades[0].qty, 0], 25)[0];
    expect(alice.cash).toBe(80);
    expect(alice.positionsValue).toBeCloseTo(d.trades[0].qty * yesPrice, 10);

    const later = standingsAt(d, new Date("2026-12-04T00:00:00Z"));
    const yesLater = prices([d.trades[0].qty, d.trades[1].qty], 25)[0];
    expect(later.find((x) => x.userId === "u1")!.positionsValue).toBeCloseTo(d.trades[0].qty * yesLater, 10);
  });

  it("after resolution, net worth is cash only (payouts are in the ledger)", () => {
    const d = scenario();
    const end = standingsAt(d, new Date("2026-12-06T00:00:00Z"));
    expect(end.map((x) => [x.userId, x.rank])).toEqual([
      ["u1", 1],
      ["u2", 2],
    ]);
    expect(end[0].positionsValue).toBe(0);
    expect(end[0].netWorth).toBeCloseTo(80 + Math.round(d.trades[0].qty * 100) / 100, 10);
    expect(end[1].netWorth).toBe(90);
  });
});

describe("movement, series, calls, gap", () => {
  it("rankMovement is positive when climbing and skips newcomers", () => {
    const before = rankStandings([
      { userId: "u1", username: "a", netWorth: 100 },
      { userId: "u2", username: "b", netWorth: 120 },
    ]) as never;
    const now = rankStandings([
      { userId: "u1", username: "a", netWorth: 130 },
      { userId: "u2", username: "b", netWorth: 120 },
      { userId: "u3", username: "c", netWorth: 140 },
    ]) as never;
    expect(rankMovement(now, before)).toEqual({ u1: 0, u2: -2 });
  });

  it("netWorthSeries samples evenly and starts each member when they joined", () => {
    const d = scenario();
    const s = netWorthSeries(d, new Date("2026-12-01T00:00:00Z"), new Date("2026-12-06T00:00:00Z"), 6);
    expect(s.u1).toHaveLength(6);
    expect(s.u1[0]).toBe(100);
    expect(s.u2).toHaveLength(5);
    expect(s.u2[s.u2.length - 1]).toBe(90);
  });

  it("callRecord counts resolved markets traded before resolution", () => {
    const d = scenario();
    const late = { ...d.trades[1], user_id: "u3", created_at: "2026-12-06T00:00:00Z" };
    const calls = callRecord([...d.trades, late], [{ market_id: "m1", winning_outcome_id: "y", resolved_at: d.resolvedAt }]);
    expect(calls).toEqual({ u1: { right: 1, total: 1 }, u2: { right: 0, total: 1 } });
  });

  it("gapToNext reports the distance to the next rank up", () => {
    const s = rankStandings([
      { userId: "u1", username: "a", netWorth: 130 },
      { userId: "u2", username: "b", netWorth: 125.5 },
      { userId: "u3", username: "c", netWorth: 125.5 },
      { userId: "u4", username: "d", netWorth: 100 },
    ]) as never;
    expect(gapToNext(s, "u1")).toBeNull();
    expect(gapToNext(s, "u3")).toMatchObject({ amount: 4.5, ahead: { userId: "u1" } });
    expect(gapToNext(s, "u4")!.ahead.userId).toBe("u3");
    expect(gapToNext(s, "nobody")).toBeNull();
  });
});
