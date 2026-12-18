import { describe, expect, it } from "vitest";
import { buyCost, floorTokens, prices, sellProceeds } from "./lmsr.ts";
import {
  MAX_TRADE,
  type MarketSnapshot,
  TradeError,
  BUSY_ERROR,
  classifyRpcError,
  parseTradeRequest,
  planTrade,
} from "./trade-plan.ts";

const MARKET_ID = "11111111-1111-4111-8111-111111111111";
const YES = "22222222-2222-4222-8222-222222222222";
const NO = "33333333-3333-4333-8333-333333333333";
const OTHER = "44444444-4444-4444-8444-444444444444";
const NOW = new Date("2026-12-18T12:00:00Z");

const market: MarketSnapshot = {
  id: MARKET_ID,
  status: "open",
  closeTime: null,
  b: 25,
  version: 7,
  outcomes: [
    { id: YES, q: 10 },
    { id: NO, q: 0 },
  ],
};

const ctx = { now: NOW, balance: 100, heldShares: 0 };

function expectTradeError(fn: () => unknown, status: number, code: string, message?: RegExp): void {
  let caught: unknown;
  try {
    fn();
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(TradeError);
  const err = caught as TradeError;
  expect(err.status).toBe(status);
  expect(err.code).toBe(code);
  expect(err.name).toBe("TradeError");
  if (message) expect(err.message).toMatch(message);
}

describe("parseTradeRequest", () => {
  it("accepts a buy and normalizes ids and cents", () => {
    expect(parseTradeRequest({ marketId: MARKET_ID.toUpperCase(), outcomeId: YES, side: "buy", amount: 0.1 + 0.2 }))
      .toEqual({ marketId: MARKET_ID, outcomeId: YES, side: "buy", amount: 0.3 });
  });

  it("accepts a sell and ignores unrelated keys", () => {
    expect(parseTradeRequest({ marketId: MARKET_ID, outcomeId: NO, side: "sell", shares: 1.5, amount: "x" }))
      .toEqual({ marketId: MARKET_ID, outcomeId: NO, side: "sell", shares: 1.5 });
  });

  it("accepts the smallest and largest buy", () => {
    expect(parseTradeRequest({ marketId: MARKET_ID, outcomeId: YES, side: "buy", amount: 0.01 })).toMatchObject({ amount: 0.01 });
    expect(parseTradeRequest({ marketId: MARKET_ID, outcomeId: YES, side: "buy", amount: MAX_TRADE })).toMatchObject({ amount: MAX_TRADE });
  });

  it.each([null, "x", 3, [MARKET_ID]])("rejects non-object body %j", (body) => {
    expectTradeError(() => parseTradeRequest(body), 400, "JM400", /JSON object/);
  });

  it.each([
    [{ outcomeId: YES, side: "buy", amount: 1 }, /marketId/],
    [{ marketId: "not-a-uuid", outcomeId: YES, side: "buy", amount: 1 }, /marketId/],
    [{ marketId: MARKET_ID, outcomeId: 42, side: "buy", amount: 1 }, /outcomeId/],
    [{ marketId: `${MARKET_ID}0`, outcomeId: YES, side: "buy", amount: 1 }, /marketId/],
    [{ marketId: MARKET_ID, outcomeId: YES, side: "hold", amount: 1 }, /side/],
    [{ marketId: MARKET_ID, outcomeId: YES, amount: 1 }, /side/],
    [{ marketId: MARKET_ID, outcomeId: YES, side: "buy" }, /amount must be a finite number/],
    [{ marketId: MARKET_ID, outcomeId: YES, side: "buy", amount: "5" }, /amount must be a finite number/],
    [{ marketId: MARKET_ID, outcomeId: YES, side: "buy", amount: Number.NaN }, /amount must be a finite number/],
    [{ marketId: MARKET_ID, outcomeId: YES, side: "buy", amount: Infinity }, /amount must be a finite number/],
    [{ marketId: MARKET_ID, outcomeId: YES, side: "buy", amount: 0 }, /greater than 0/],
    [{ marketId: MARKET_ID, outcomeId: YES, side: "buy", amount: -1 }, /greater than 0/],
    [{ marketId: MARKET_ID, outcomeId: YES, side: "buy", amount: MAX_TRADE + 1 }, /at most/],
    [{ marketId: MARKET_ID, outcomeId: YES, side: "buy", amount: 0.001 }, /whole number of cents/],
    [{ marketId: MARKET_ID, outcomeId: YES, side: "buy", amount: 1.234 }, /whole number of cents/],
    [{ marketId: MARKET_ID, outcomeId: YES, side: "sell", amount: 1 }, /shares must be a finite number/],
    [{ marketId: MARKET_ID, outcomeId: YES, side: "sell", shares: 0 }, /greater than 0/],
  ])("rejects %j", (body, message) => {
    expectTradeError(() => parseTradeRequest(body), 400, "JM400", message);
  });
});

describe("planTrade buy", () => {
  const req = { marketId: MARKET_ID, outcomeId: YES, side: "buy", amount: 5 } as const;

  it("prices a buy with lmsr.ts against the snapshot version", () => {
    const plan = planTrade(market, req, ctx);
    expect(plan).toMatchObject({ outcomeId: YES, side: "buy", tokens: 5, expectedVersion: 7 });
    expect(buyCost([10, 0], 25, 0, plan.shares)).toBeCloseTo(5, 9);
    expect(plan.quote.pricesBefore).toEqual(prices([10, 0], 25));
    expect(plan.quote.pricesAfter[0]).toBeGreaterThan(plan.quote.pricesBefore[0]);
    expect(plan.tokens).toBeLessThan(plan.shares);
  });

  it("allows spending the entire balance", () => {
    expect(planTrade(market, req, { ...ctx, balance: 5 }).tokens).toBe(5);
  });

  it("allows trading before a future close time", () => {
    const later = { ...market, closeTime: "2026-12-18T12:00:01Z" };
    expect(planTrade(later, req, ctx).tokens).toBe(5);
  });

  it("rejects spending more than the balance", () => {
    expectTradeError(() => planTrade(market, req, { ...ctx, balance: 4.99 }), 402, "JM402", /insufficient/);
  });

  it.each(["resolved", "cancelled"] as const)("rejects a %s market", (status) => {
    expectTradeError(() => planTrade({ ...market, status }, req, ctx), 409, "JM409", new RegExp(status));
  });

  it("rejects a market at or past its close time", () => {
    expectTradeError(
      () => planTrade({ ...market, closeTime: NOW.toISOString() }, req, ctx),
      409,
      "JM409",
      /closed/,
    );
  });

  it("rejects an outcome from another market", () => {
    expectTradeError(() => planTrade(market, { ...req, outcomeId: OTHER }, ctx), 404, "JM404");
  });

  it("maps pricing failures to 400", () => {
    expectTradeError(() => planTrade({ ...market, b: 0 }, req, ctx), 400, "JM400", /cannot price/);
  });
});

describe("planTrade sell", () => {
  const req = { marketId: MARKET_ID, outcomeId: YES, side: "sell", shares: 4 } as const;

  it("prices a sell with proceeds floored to the cent", () => {
    const plan = planTrade(market, req, { ...ctx, heldShares: 10 });
    expect(plan).toMatchObject({ outcomeId: YES, side: "sell", shares: 4, expectedVersion: 7 });
    expect(plan.tokens).toBe(floorTokens(sellProceeds([10, 0], 25, 0, 4)));
    expect(plan.quote.q).toEqual([6, 0]);
  });

  it("snaps float noise above the holding to the exact holding", () => {
    const held = 3.000000000123;
    const plan = planTrade(market, { ...req, shares: held + 5e-10 }, { ...ctx, heldShares: held });
    expect(plan.shares).toBe(held);
  });

  it("rejects selling more than held", () => {
    expectTradeError(() => planTrade(market, req, { ...ctx, heldShares: 3.99 }), 409, "JM409", /hold/);
  });

  it("rejects selling without a position, even within the noise tolerance", () => {
    expectTradeError(() => planTrade(market, { ...req, shares: 1e-10 }, ctx), 409, "JM409", /hold/);
  });

  it("rejects sells whose proceeds floor to 0", () => {
    expectTradeError(
      () => planTrade(market, { ...req, shares: 1e-4 }, { ...ctx, heldShares: 10 }),
      400,
      "JM400",
      /too small to sell/,
    );
  });
});

describe("classifyRpcError", () => {
  it("retries a stale quote", () => {
    expect(classifyRpcError({ code: "JM409", message: "market moved; re-quote", hint: "stale_quote" })).toEqual({ retry: null });
  });

  it("hands back the fresh market when the database supplies it", () => {
    const snap = { version: 7, outcomes: [{ id: "a", q: 1.5 }, { id: "b", q: 0 }] };
    expect(classifyRpcError({ code: "JM409", hint: "stale_quote", details: JSON.stringify(snap) })).toEqual({ retry: snap });
  });

  it.each(["", "not json", "null", "5", '{"version":"7","outcomes":[]}', '{"version":7,"outcomes":[]}', '{"version":7,"outcomes":[{"id":"a","q":"1"}]}', '{"version":7,"outcomes":[{"id":"a","q":null}]}'])(
    "ignores a malformed snapshot (%s) and asks for a re-read",
    (details) => {
      expect(classifyRpcError({ code: "JM409", hint: "stale_quote", details })).toEqual({ retry: null });
    },
  );

  it("busy error is a 503 with its own code", () => {
    expect(BUSY_ERROR()).toMatchObject({ status: 503, code: "JM503" });
  });

  it.each([
    ["JM400", 400],
    ["JM402", 402],
    ["JM403", 403],
    ["JM404", 404],
    ["JM409", 409],
    ["JM500", 500],
  ])("maps %s to status %i with the server message", (code, status) => {
    const err = classifyRpcError({ code, message: "server says no" });
    expect(err).toBeInstanceOf(TradeError);
    expect(err).toMatchObject({ status, code, message: "server says no" });
  });

  it("falls back to a generic message for JMxxx without one", () => {
    expect(classifyRpcError({ code: "JM409", hint: "other" })).toMatchObject({ status: 409, message: "trade failed" });
  });

  it.each([{}, { code: "23505", message: "duplicate key value violates unique constraint" }, { code: "JM4090" }])(
    "hides non-JM errors behind a 500: %j",
    (err) => {
      expect(classifyRpcError(err)).toMatchObject({ status: 500, code: "JM500", message: "trade failed" });
    },
  );
});
