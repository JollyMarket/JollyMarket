import { describe, expect, it } from "vitest";
import {
  DEFAULT_B,
  LmsrError,
  buyCost,
  cost,
  floorTokens,
  initialQ,
  isWholeCents,
  maxSubsidy,
  price,
  priceHistory,
  prices,
  quoteBuy,
  quoteSell,
  roundTokens,
  sellProceeds,
  sharesForSpend,
} from "./lmsr.ts";

const b = DEFAULT_B;

/** Naive C(q) straight from the PRD formula, for cross-checking the stable version. */
const naiveCost = (q: number[], bb: number) => bb * Math.log(q.reduce((s, v) => s + Math.exp(v / bb), 0));

describe("cost", () => {
  it("is b·ln N at the uniform starting point", () => {
    expect(cost([0, 0], b)).toBeCloseTo(b * Math.log(2), 12);
    expect(cost([0, 0, 0, 0], b)).toBeCloseTo(b * Math.log(4), 12);
  });

  it("matches the naive PRD formula", () => {
    for (const q of [[3, -7], [10, 40], [-5, 0, 12]]) {
      expect(cost(q, b)).toBeCloseTo(naiveCost(q, b), 10);
    }
  });

  it("stays finite where the naive formula overflows", () => {
    const q = [50_000, 49_990];
    expect(Number.isFinite(naiveCost(q, b))).toBe(false);
    expect(cost(q, b)).toBeCloseTo(50_000 + b * Math.log(1 + Math.exp(-10 / b)), 6);
  });
});

describe("prices", () => {
  it("is uniform at q = 0", () => {
    expect(prices([0, 0], b)).toEqual([0.5, 0.5]);
    for (const p of prices([0, 0, 0], b)) expect(p).toBeCloseTo(1 / 3, 15);
  });

  it("matches the binary PRD formula and sums to 1", () => {
    const q = [12, 4];
    const yes = Math.exp(12 / b) / (Math.exp(12 / b) + Math.exp(4 / b));
    const ps = prices(q, b);
    expect(ps[0]).toBeCloseTo(yes, 15);
    expect(ps[0] + ps[1]).toBeCloseTo(1, 15);
  });

  it("price() returns one outcome", () => {
    expect(price([12, 4], b, 1)).toBeCloseTo(prices([12, 4], b)[1], 15);
  });

  it("is invariant to shifting all q by a constant", () => {
    const a = prices([3, 9, -1], b);
    const c = prices([103, 109, 99], b);
    a.forEach((p, i) => expect(c[i]).toBeCloseTo(p, 12));
  });
});

describe("buyCost / sellProceeds", () => {
  it("equal the cost-function difference", () => {
    const q = [7, -3, 2];
    expect(buyCost(q, b, 1, 5)).toBeCloseTo(cost([7, 2, 2], b) - cost(q, b), 10);
    expect(sellProceeds(q, b, 0, 4)).toBeCloseTo(cost(q, b) - cost([3, -3, 2], b), 10);
  });

  it("round-trips: selling what was just bought returns the exact cost", () => {
    const q = [5, 1];
    const c = buyCost(q, b, 0, 9);
    expect(sellProceeds([14, 1], b, 0, 9)).toBeCloseTo(c, 10);
  });

  it("agree with the cost-function difference on both sides of the large-Δ switch", () => {
    for (const shares of [24.9, 25, 25.1, 60]) {
      expect(buyCost([3, -2], b, 0, shares)).toBeCloseTo(naiveCost([3 + shares, -2], b) - naiveCost([3, -2], b), 9);
      expect(sellProceeds([80, 10], b, 0, shares)).toBeCloseTo(naiveCost([80, 10], b) - naiveCost([80 - shares, 10], b), 9);
    }
  });

  it("stay finite for huge trades and saturated prices", () => {
    expect(buyCost([0, 0], b, 0, 100_000)).toBeCloseTo(100_000 - b * Math.log(2), 6);
    expect(sellProceeds([100_000, 0], b, 0, 20_000)).toBeCloseTo(20_000, 6);
    // Worthless shares (price underflowed to 0) sell for nothing.
    expect(sellProceeds([0, 1e6], 1, 0, 10)).toBeCloseTo(0, 12);
  });

  it("costs less than the share count (price < 1) and more than 0", () => {
    const c = buyCost([0, 0], b, 0, 10);
    expect(c).toBeGreaterThan(0);
    expect(c).toBeLessThan(10);
  });

  it("small trades move the price by about Δ/(4b) per share near 0.5 (PRD §6)", () => {
    const after = prices([1, 0], b)[0];
    expect(after - 0.5).toBeCloseTo(1 / (4 * b), 3);
  });
});

describe("sharesForSpend", () => {
  it("is the inverse of buyCost", () => {
    for (const [q, i, amount] of [
      [[0, 0], 0, 10],
      [[30, -4], 1, 2.5],
      [[1, 2, 3], 2, 40],
    ] as const) {
      const shares = sharesForSpend(q, b, i, amount);
      expect(buyCost(q, b, i, shares)).toBeCloseTo(amount, 9);
    }
  });

  it("10 tokens at b=25 from 0.5 buys ~17.1 shares and moves YES to ~0.665", () => {
    const shares = sharesForSpend([0, 0], b, 0, 10);
    expect(shares).toBeCloseTo(17.125, 2);
    expect(prices([shares, 0], b)[0]).toBeCloseTo(0.665, 3);
  });

  it("throws when the result is not representable", () => {
    expect(() => sharesForSpend([0, 1e6], 1, 0, 1)).toThrow(LmsrError);
    expect(() => sharesForSpend([0, 1e6], 1, 0, 10)).toThrow(LmsrError);
  });

  it("stays exact for spends far beyond the log1p range", () => {
    expect(sharesForSpend([0, 0], b, 0, 20_000)).toBeCloseTo(20_000 + b * Math.log(2), 6);
  });
});

describe("initialQ / maxSubsidy", () => {
  it("defaults to zeros", () => {
    expect(initialQ(2, b)).toEqual([0, 0]);
    expect(initialQ(3, b)).toEqual([0, 0, 0]);
  });

  it("binary override lands on the requested price", () => {
    expect(prices(initialQ(2, b, 0.7), b)[0]).toBeCloseTo(0.7, 12);
    expect(prices(initialQ(2, b, 0.2), b)[0]).toBeCloseTo(0.2, 12);
  });

  it("rejects bad inputs", () => {
    expect(() => initialQ(1, b)).toThrow(LmsrError);
    expect(() => initialQ(2.5, b)).toThrow(LmsrError);
    expect(() => initialQ(3, b, 0.5)).toThrow(/binary/);
    expect(() => initialQ(2, b, 0)).toThrow(LmsrError);
    expect(() => initialQ(2, b, 1)).toThrow(LmsrError);
    expect(() => initialQ(2, b, Number.NaN)).toThrow(LmsrError);
    expect(() => initialQ(2, 0)).toThrow(LmsrError);
  });

  it("bounds the market maker's loss by −b·ln(min p) of the opening prices", () => {
    expect(maxSubsidy([0, 0], b)).toBeCloseTo(b * Math.log(2), 12);
    expect(maxSubsidy([0, 0, 0], b)).toBeCloseTo(b * Math.log(3), 12);
    for (const k of [10, 100, 1000]) {
      expect(k - buyCost([0, 0], b, 0, k)).toBeLessThan(maxSubsidy([0, 0], b));
    }
    expect(1000 - buyCost([0, 0], b, 0, 1000)).toBeCloseTo(maxSubsidy([0, 0], b), 6);
    // Opened at YES = 0.7: the cheap side (NO at 0.3) sets the bound, −25·ln 0.3 ≈ 30.10.
    const q0 = initialQ(2, b, 0.7);
    expect(maxSubsidy(q0, b)).toBeCloseTo(-b * Math.log(0.3), 10);
    expect(1000 - buyCost(q0, b, 1, 1000)).toBeCloseTo(maxSubsidy(q0, b), 6);
    expect(() => maxSubsidy([0], b)).toThrow(LmsrError);
  });
});

describe("token rounding", () => {
  it("floorTokens floors to the cent, tolerating float noise", () => {
    expect(floorTokens(1.239)).toBe(1.23);
    expect(floorTokens(0.29)).toBe(0.29);
    expect(floorTokens(0.1 + 0.2)).toBe(0.3);
    expect(floorTokens(0)).toBe(0);
    // Never rounds up into the next cent, even a hair below it.
    expect(floorTokens(0.2899999999)).toBe(0.28);
  });

  it("roundTokens rounds half up", () => {
    expect(roundTokens(1.005)).toBe(1.01);
    expect(roundTokens(1.004)).toBe(1);
    expect(roundTokens(17.125)).toBe(17.13);
  });

  it("isWholeCents", () => {
    expect(isWholeCents(0.1 + 0.2)).toBe(true);
    expect(isWholeCents(5)).toBe(true);
    expect(isWholeCents(1.234)).toBe(false);
    expect(isWholeCents(Number.NaN)).toBe(false);
    expect(isWholeCents(Number.POSITIVE_INFINITY)).toBe(false);
  });
});

describe("quoteBuy / quoteSell", () => {
  it("buy charges exactly the amount and moves only outcome i", () => {
    const qt = quoteBuy([0, 0], b, 1, 0.1 + 0.2);
    expect(qt.tokens).toBe(0.3);
    expect(qt.side).toBe("buy");
    expect(qt.outcome).toBe(1);
    expect(qt.q[0]).toBe(0);
    expect(qt.q[1]).toBeCloseTo(qt.shares, 15);
    expect(qt.avgPrice).toBeCloseTo(0.3 / qt.shares, 15);
    expect(qt.pricesBefore).toEqual([0.5, 0.5]);
    expect(qt.pricesAfter[1]).toBeGreaterThan(0.5);
  });

  it("buy at a price saturated to 1 is refused with a clear message", () => {
    // q gap of 40·b: the other outcome's price is below float precision, so shares == tokens.
    expect(() => quoteBuy([1000, 0], 25, 0, 5)).toThrow(/already priced at 100%/);
    // The near-impossible side is still buyable (and cheap per share).
    expect(quoteBuy([1000, 0], 25, 1, 5).shares).toBeGreaterThan(5);
  });

  it("buy rejects sub-cent amounts", () => {
    expect(() => quoteBuy([0, 0], b, 0, 1.234)).toThrow(/cents/);
  });

  it("sell floors proceeds and never pays more than the exact value", () => {
    const bought = quoteBuy([0, 0], b, 0, 10);
    const sold = quoteSell(bought.q, b, 0, bought.shares);
    expect(sold.side).toBe("sell");
    expect(sold.tokens).toBeLessThanOrEqual(10);
    expect(sold.tokens).toBeGreaterThanOrEqual(9.99);
    expect(sold.q[0]).toBeCloseTo(0, 9);
    expect(sold.avgPrice).toBeCloseTo(sold.tokens / bought.shares, 15);
    expect(sold.pricesAfter[0]).toBeCloseTo(0.5, 9);
  });
});

describe("priceHistory", () => {
  it("replays trades to the same final prices", () => {
    const q0 = initialQ(2, b, 0.6);
    const trades = [
      { outcome: 0, side: "buy" as const, shares: 8, at: "t1" },
      { outcome: 1, side: "buy" as const, shares: 20, at: "t2" },
      { outcome: 0, side: "sell" as const, shares: 3, at: "t3" },
    ];
    const h = priceHistory(q0, b, trades, "t0");
    expect(h.map((p) => p.at)).toEqual(["t0", "t1", "t2", "t3"]);
    expect(h[0].prices[0]).toBeCloseTo(0.6, 12);
    const final = prices([q0[0] + 5, q0[1] + 20], b);
    expect(h[3].prices[0]).toBeCloseTo(final[0], 12);
  });

  it("rejects unknown outcomes and non-positive sizes", () => {
    expect(() => priceHistory([0, 0], b, [{ outcome: 2, side: "buy", shares: 1, at: "x" }], "t0")).toThrow(
      LmsrError,
    );
    expect(() => priceHistory([0, 0], b, [{ outcome: 0, side: "sell", shares: -3, at: "x" }], "t0")).toThrow(
      /shares/,
    );
  });
});

describe("input validation", () => {
  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])("rejects b = %s", (bad) => {
    expect(() => cost([0, 0], bad)).toThrow(LmsrError);
    expect(() => prices([0, 0], bad)).toThrow(LmsrError);
  });

  it("rejects malformed q", () => {
    expect(() => cost([0], b)).toThrow(/at least 2/);
    expect(() => prices([0, Number.NaN], b)).toThrow(/finite/);
  });

  it.each([-1, 2, 0.5])("rejects outcome index %s", (i) => {
    expect(() => price([0, 0], b, i)).toThrow(/out of range/);
  });

  it.each([0, -2, Number.NaN])("rejects non-positive size %s", (v) => {
    expect(() => buyCost([0, 0], b, 0, v)).toThrow(/shares/);
    expect(() => sellProceeds([0, 0], b, 0, v)).toThrow(/shares/);
    expect(() => sharesForSpend([0, 0], b, 0, v)).toThrow(/amount/);
  });

  it("rejects non-representable buy costs", () => {
    expect(() => buyCost([0, 1e6], 1, 0, 1000)).toThrow(/not representable/);
  });

  it("LmsrError carries its name", () => {
    expect(new LmsrError("x").name).toBe("LmsrError");
  });
});
