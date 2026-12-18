/**
 * LMSR (logarithmic market scoring rule) market maker math.
 *
 * Single source of truth for pricing (PLAN.md ADR-003). Pure TypeScript with no
 * runtime dependencies so it runs unchanged in Next.js and in Deno Edge Functions.
 * Coverage is held at 100% (docs/testing.md). See docs/pricing.md for the derivations.
 *
 * Notation: q = outstanding shares per outcome, b = liquidity, p_i = price of outcome i.
 */

/** Global default liquidity parameter (PRD §6). */
export const DEFAULT_B = 25;

/** Token amounts are stored with two decimals (numeric(14,2)). */
export const TOKEN_SCALE = 100;

/** Tolerance used when snapping float results to cents. */
const CENT_EPSILON = 1e-7;

export class LmsrError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LmsrError";
  }
}

function assertB(b: number): void {
  if (!Number.isFinite(b) || b <= 0) throw new LmsrError(`b must be a positive finite number, got ${b}`);
}

function assertQ(q: readonly number[]): void {
  if (q.length < 2) throw new LmsrError(`a market needs at least 2 outcomes, got ${q.length}`);
  for (const v of q) {
    if (!Number.isFinite(v)) throw new LmsrError(`q values must be finite, got ${v}`);
  }
}

function assertOutcome(q: readonly number[], i: number): void {
  if (!Number.isInteger(i) || i < 0 || i >= q.length) {
    throw new LmsrError(`outcome index ${i} out of range 0..${q.length - 1}`);
  }
}

function assertPositive(name: string, v: number): void {
  if (!Number.isFinite(v) || v <= 0) throw new LmsrError(`${name} must be a positive finite number, got ${v}`);
}

function assertFiniteResult(name: string, v: number): number {
  if (!Number.isFinite(v)) throw new LmsrError(`${name} is not representable (market too far out of range)`);
  return v;
}

/** C(q) = b · ln Σ_j exp(q_j / b), computed with the log-sum-exp shift for stability. */
export function cost(q: readonly number[], b: number): number {
  assertB(b);
  assertQ(q);
  const m = Math.max(...q);
  let sum = 0;
  for (const v of q) sum += Math.exp((v - m) / b);
  return m + b * Math.log(sum);
}

/** p_i = exp(q_i / b) / Σ_j exp(q_j / b). Always sums to 1. */
export function prices(q: readonly number[], b: number): number[] {
  assertB(b);
  assertQ(q);
  const m = Math.max(...q);
  const w = q.map((v) => Math.exp((v - m) / b));
  const sum = w.reduce((a, x) => a + x, 0);
  return w.map((x) => x / sum);
}

/** Price of a single outcome. */
export function price(q: readonly number[], b: number, i: number): number {
  assertQ(q);
  assertOutcome(q, i);
  return prices(q, b)[i];
}

/**
 * Exact (unrounded) cost of buying `shares` of outcome i:
 * C(q + Δe_i) − C(q) = b · ln(1 + p_i (e^{Δ/b} − 1)).
 */
export function buyCost(q: readonly number[], b: number, i: number, shares: number): number {
  assertPositive("shares", shares);
  const p = price(q, b, i);
  return assertFiniteResult("cost", b * Math.log1p(p * Math.expm1(shares / b)));
}

/**
 * Exact (unrounded) proceeds of selling `shares` of outcome i back to the market maker:
 * C(q) − C(q − Δe_i) = −b · ln(1 + p_i (e^{−Δ/b} − 1)).
 */
export function sellProceeds(q: readonly number[], b: number, i: number, shares: number): number {
  assertPositive("shares", shares);
  const p = price(q, b, i);
  return -b * Math.log1p(p * Math.expm1(-shares / b));
}

/**
 * Shares of outcome i obtained for spending exactly `amount` tokens (closed-form inverse of buyCost):
 * Δ = b · ln(1 + (e^{A/b} − 1) / p_i).
 */
export function sharesForSpend(q: readonly number[], b: number, i: number, amount: number): number {
  assertPositive("amount", amount);
  const p = price(q, b, i);
  return assertFiniteResult("shares", b * Math.log1p(Math.expm1(amount / b) / p));
}

/**
 * Initial share vector. Default: all zeros → uniform 1/N.
 * Binary override to YES price p: q_yes = b · ln(p / (1 − p)), q_no = 0 (PRD §5).
 */
export function initialQ(outcomes: number, b: number, yesPrice?: number): number[] {
  assertB(b);
  if (!Number.isInteger(outcomes) || outcomes < 2) {
    throw new LmsrError(`a market needs at least 2 outcomes, got ${outcomes}`);
  }
  if (yesPrice === undefined) return new Array<number>(outcomes).fill(0);
  if (outcomes !== 2) throw new LmsrError("an initial price override is only defined for binary markets");
  if (!(yesPrice > 0 && yesPrice < 1)) throw new LmsrError(`initial price must be in (0, 1), got ${yesPrice}`);
  return [b * Math.log(yesPrice / (1 - yesPrice)), 0];
}

/** Worst-case market-maker subsidy for N outcomes starting at uniform prices: b · ln N. */
export function maxSubsidy(outcomes: number, b: number): number {
  assertB(b);
  if (!Number.isInteger(outcomes) || outcomes < 2) {
    throw new LmsrError(`a market needs at least 2 outcomes, got ${outcomes}`);
  }
  return b * Math.log(outcomes);
}

/** Round a token amount down to the cent (used for proceeds paid to traders). */
export function floorTokens(x: number): number {
  return Math.floor(x * TOKEN_SCALE + CENT_EPSILON) / TOKEN_SCALE;
}

/** Round a token amount half-up to the cent (used for payouts of winning shares). */
export function roundTokens(x: number): number {
  return Math.round(x * TOKEN_SCALE + CENT_EPSILON) / TOKEN_SCALE;
}

/** True when x is a whole number of cents (within float noise). */
export function isWholeCents(x: number): boolean {
  return Number.isFinite(x) && Math.abs(x * TOKEN_SCALE - Math.round(x * TOKEN_SCALE)) < 1e-6;
}

export interface Quote {
  outcome: number;
  side: "buy" | "sell";
  /** Shares bought or sold (exact, unrounded). */
  shares: number;
  /** Tokens moved, in cents precision: paid by the trader on buy, received on sell. */
  tokens: number;
  /** tokens / shares — informational only (PRD §7). */
  avgPrice: number;
  /** Share vector after the trade. */
  q: number[];
  pricesBefore: number[];
  pricesAfter: number[];
}

/** Quote a buy of outcome i for exactly `amount` tokens (amount must be whole cents). */
export function quoteBuy(q: readonly number[], b: number, i: number, amount: number): Quote {
  if (!isWholeCents(amount)) throw new LmsrError(`amount must be a whole number of cents, got ${amount}`);
  const tokens = Math.round(amount * TOKEN_SCALE) / TOKEN_SCALE;
  const shares = sharesForSpend(q, b, i, tokens);
  const next = q.slice();
  next[i] += shares;
  return {
    outcome: i,
    side: "buy",
    shares,
    tokens,
    avgPrice: tokens / shares,
    q: next,
    pricesBefore: prices(q, b),
    pricesAfter: prices(next, b),
  };
}

/** Quote a sell of `shares` of outcome i; proceeds are floored to the cent. */
export function quoteSell(q: readonly number[], b: number, i: number, shares: number): Quote {
  const tokens = floorTokens(sellProceeds(q, b, i, shares));
  const next = q.slice();
  next[i] -= shares;
  return {
    outcome: i,
    side: "sell",
    shares,
    tokens,
    avgPrice: tokens / shares,
    q: next,
    pricesBefore: prices(q, b),
    pricesAfter: prices(next, b),
  };
}

export interface HistoryTrade {
  outcome: number;
  side: "buy" | "sell";
  shares: number;
  at: string;
}

export interface PricePoint {
  at: string;
  prices: number[];
}

/**
 * Replay trades from the initial share vector to derive a price series
 * (PRD §9: no PriceSnapshot table; charts derive from Trade).
 */
export function priceHistory(
  q0: readonly number[],
  b: number,
  trades: readonly HistoryTrade[],
  start: string,
): PricePoint[] {
  const q = q0.slice();
  const points: PricePoint[] = [{ at: start, prices: prices(q, b) }];
  for (const t of trades) {
    assertOutcome(q, t.outcome);
    q[t.outcome] += t.side === "buy" ? t.shares : -t.shares;
    points.push({ at: t.at, prices: prices(q, b) });
  }
  return points;
}
