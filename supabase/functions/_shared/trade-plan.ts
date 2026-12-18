/**
 * Pure planning for the `trade` Edge Function: request validation, pre-flight checks and
 * pricing via lmsr.ts against a market snapshot, plus mapping of apply_trade RPC errors.
 *
 * No runtime dependencies besides lmsr.ts so it runs in Node (Vitest) and Deno unchanged.
 * Coverage is held at 100% (docs/testing.md). apply_trade re-checks everything under a row
 * lock; these checks give fast, friendly errors and keep doomed RPCs off the database.
 */
import { LmsrError, type Quote, isWholeCents, quoteBuy, quoteSell } from "./lmsr.ts";

/** Error with an HTTP status and the matching JMxxx code (docs/data-model.md). */
export class TradeError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "TradeError";
    this.status = status;
    this.code = code;
  }
}

export type TradeRequest =
  | { marketId: string; outcomeId: string; side: "buy"; amount: number }
  | { marketId: string; outcomeId: string; side: "sell"; shares: number };

export interface MarketSnapshot {
  id: string;
  status: "open" | "resolved" | "cancelled";
  closeTime: string | null;
  b: number;
  version: number;
  /** Ordered by outcomes.position (index = LMSR outcome index). */
  outcomes: { id: string; q: number }[];
}

export interface TradeContext {
  now: Date;
  /** Caller's account balance in tokens. */
  balance: number;
  /** Caller's current shares of the requested outcome (0 when no position). */
  heldShares: number;
}

export interface TradePlan {
  outcomeId: string;
  side: "buy" | "sell";
  shares: number;
  tokens: number;
  expectedVersion: number;
  quote: Quote;
}

/** Upper bound apply_trade accepts for both tokens and shares. */
export const MAX_TRADE = 1e9;

/** Float noise tolerated when selling an entire position (mirrors apply_trade). */
export const SHARE_EPSILON = 1e-9;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function badRequest(message: string): TradeError {
  return new TradeError(400, "JM400", message);
}

function requireUuid(body: Record<string, unknown>, key: string): string {
  const v = body[key];
  if (typeof v !== "string" || !UUID_RE.test(v)) throw badRequest(`${key} must be a uuid`);
  return v.toLowerCase();
}

function requireNumber(body: Record<string, unknown>, key: string): number {
  const v = body[key];
  if (typeof v !== "number" || !Number.isFinite(v)) throw badRequest(`${key} must be a finite number`);
  if (v <= 0 || v > MAX_TRADE) throw badRequest(`${key} must be greater than 0 and at most ${MAX_TRADE}`);
  return v;
}

/** Strictly validates a JSON request body; throws TradeError 400 on any problem. */
export function parseTradeRequest(body: unknown): TradeRequest {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw badRequest("request body must be a JSON object");
  }
  const obj = body as Record<string, unknown>;
  const marketId = requireUuid(obj, "marketId");
  const outcomeId = requireUuid(obj, "outcomeId");
  if (obj.side === "buy") {
    const amount = requireNumber(obj, "amount");
    if (amount < 0.01 || !isWholeCents(amount)) throw badRequest("amount must be a whole number of cents, at least 0.01");
    return { marketId, outcomeId, side: "buy", amount: Math.round(amount * 100) / 100 };
  }
  if (obj.side === "sell") {
    return { marketId, outcomeId, side: "sell", shares: requireNumber(obj, "shares") };
  }
  throw badRequest('side must be "buy" or "sell"');
}

/** Prices `req` against `market` and checks it can succeed; throws TradeError otherwise. */
export function planTrade(market: MarketSnapshot, req: TradeRequest, ctx: TradeContext): TradePlan {
  if (market.status !== "open") throw new TradeError(409, "JM409", `market is ${market.status}`);
  if (market.closeTime !== null && Date.parse(market.closeTime) <= ctx.now.getTime()) {
    throw new TradeError(409, "JM409", "market is closed for trading");
  }
  const index = market.outcomes.findIndex((o) => o.id === req.outcomeId);
  if (index < 0) throw new TradeError(404, "JM404", "outcome not in market");

  let quote: Quote;
  try {
    const q = market.outcomes.map((o) => o.q);
    if (req.side === "buy") {
      if (req.amount > ctx.balance) throw new TradeError(402, "JM402", "insufficient balance");
      quote = quoteBuy(q, market.b, index, req.amount);
    } else {
      if (ctx.heldShares <= 0 || req.shares > ctx.heldShares + SHARE_EPSILON) {
        throw new TradeError(409, "JM409", "you do not hold that many shares");
      }
      // "Sell all" from a rounded display value: snap float noise to the exact holding.
      quote = quoteSell(q, market.b, index, Math.min(req.shares, ctx.heldShares));
      if (quote.tokens <= 0) throw badRequest("too small to sell: proceeds round down to 0");
    }
  } catch (e) {
    if (e instanceof LmsrError) throw badRequest(`cannot price this trade: ${e.message}`);
    throw e;
  }
  return {
    outcomeId: req.outcomeId,
    side: req.side,
    shares: quote.shares,
    tokens: quote.tokens,
    expectedVersion: market.version,
    quote,
  };
}

const JM_CODE_RE = /^JM(\d{3})$/;

/** The market as apply_trade saw it when it refused a stale quote (see migration 800). */
export interface StaleSnapshot {
  version: number;
  outcomes: { id: string; q: number }[];
}

function parseSnapshot(details: string | undefined): StaleSnapshot | null {
  if (!details) return null;
  try {
    const d: unknown = JSON.parse(details);
    if (typeof d !== "object" || d === null) return null;
    const { version, outcomes } = d as { version?: unknown; outcomes?: unknown };
    if (typeof version !== "number" || !Array.isArray(outcomes)) return null;
    const ok = outcomes.every((o) => typeof o?.id === "string" && typeof o?.q === "number" && Number.isFinite(o.q));
    return ok && outcomes.length > 0 ? { version, outcomes } : null;
  } catch {
    return null;
  }
}

/**
 * Maps an apply_trade RPC error: a stale quote means re-plan ("retry", with the fresh market when the
 * database supplied it so no re-read is needed); other JMxxx codes become a TradeError with that
 * status; anything else is an opaque 500.
 */
export function classifyRpcError(err: { code?: string; message?: string; hint?: string; details?: string }): TradeError | { retry: StaleSnapshot | null } {
  const match = JM_CODE_RE.exec(err.code ?? "");
  if (!match) return new TradeError(500, "JM500", "trade failed");
  if (err.code === "JM409" && err.hint === "stale_quote") return { retry: parseSnapshot(err.details) };
  return new TradeError(Number(match[1]), err.code as string, err.message || "trade failed");
}

/** Contention outlasted every attempt: distinct from JM409 (a real conflict) so clients can retry. */
export const BUSY_ERROR = (): TradeError => new TradeError(503, "JM503", "the market is busy right now; please try again");
