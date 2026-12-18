// `trade` Edge Function: prices a buy/sell with lmsr.ts and applies it via apply_trade
// (service role) with optimistic concurrency on markets.version. See docs/flows.md#trade.
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  type MarketSnapshot,
  TradeError,
  type TradeRequest,
  BUSY_ERROR,
  classifyRpcError,
  parseTradeRequest,
  planTrade,
} from "../_shared/trade-plan.ts";

// Contention scales with simultaneous traders on one market (member_cap defaults to 20); see
// scripts/bench-trade-contention.mts for the model behind this number.
const MAX_ATTEMPTS = 25;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!supabaseUrl || !serviceRoleKey) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

interface MarketRow {
  id: string;
  status: MarketSnapshot["status"];
  close_time: string | null;
  b: number;
  version: number;
  jolly_id: string;
}

interface MembershipRow {
  accounts: { balance: number } | null;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

/** Throws on a PostgREST read error; the message is logged, never returned to the caller. */
function readOrThrow<T>(what: string, res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`reading ${what} failed: ${res.error.message}`);
  return res.data;
}

interface TradeView {
  market: MarketRow;
  balance: number;
  heldShares: number;
  outcomes: { id: string; q: number }[];
}

/** Reads everything planTrade needs; throws 404 for a missing market or a non-member. */
async function loadView(userId: string, req: TradeRequest): Promise<TradeView> {
  const market = readOrThrow(
    "market",
    await admin
      .from("markets")
      .select("id,status,close_time,b,version,jolly_id")
      .eq("id", req.marketId)
      .maybeSingle<MarketRow>(),
  );
  if (!market) throw new TradeError(404, "JM404", "market not found");

  const [membershipRes, outcomesRes, positionRes] = await Promise.all([
    admin
      .from("memberships")
      .select("accounts(balance)")
      .eq("jolly_id", market.jolly_id)
      .eq("user_id", userId)
      .maybeSingle<MembershipRow>(),
    admin.from("outcomes").select("id,q").eq("market_id", market.id).order("position").returns<{ id: string; q: number }[]>(),
    req.side === "sell"
      ? admin
        .from("positions")
        .select("shares")
        .eq("user_id", userId)
        .eq("outcome_id", req.outcomeId)
        .maybeSingle<{ shares: number }>()
      : Promise.resolve({ data: null, error: null }),
  ]);
  const membership = readOrThrow("membership", membershipRes);
  // Non-members get the same answer as a missing market so market ids don't leak across Jollies.
  if (!membership?.accounts) throw new TradeError(404, "JM404", "market not found");
  return {
    market,
    balance: Number(membership.accounts.balance),
    heldShares: readOrThrow("position", positionRes)?.shares ?? 0,
    outcomes: readOrThrow("outcomes", outcomesRes) ?? [],
  };
}

/** Short random pause so contenders that just collided don't all retry in the same instant. */
function backoff(attempt: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, Math.random() * 5 * Math.min(attempt, 6));
  return promise;
}

async function executeTrade(userId: string, req: TradeRequest): Promise<Response> {
  const view = await loadView(userId, req);
  // After a stale-quote error the database hands back the current version and q, so a retry is one
  // RPC instead of three reads. Balance and holdings come from the first read: only this user's own
  // parallel trades change them, and apply_trade re-checks both under lock.
  let version = view.market.version;
  let outcomes = view.outcomes;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const { market } = view;
    const plan = planTrade(
      { id: market.id, status: market.status, closeTime: market.close_time, b: market.b, version, outcomes },
      req,
      { now: new Date(), balance: view.balance, heldShares: view.heldShares },
    );

    const { data: trade, error } = await admin.rpc("apply_trade", {
      p_user: userId,
      p_market: market.id,
      p_outcome: plan.outcomeId,
      p_side: plan.side,
      p_shares: plan.shares,
      p_tokens: plan.tokens,
      p_expected_version: plan.expectedVersion,
    });
    if (!error) {
      return json(200, { trade, pricesAfter: plan.quote.pricesAfter, tokens: plan.tokens, shares: plan.shares });
    }
    const outcome = classifyRpcError(error);
    if (outcome instanceof TradeError) {
      if (outcome.status === 500) console.error(`apply_trade failed: ${error.code} ${error.message}`);
      throw outcome;
    }
    if (outcome.retry) {
      ({ version, outcomes } = outcome.retry);
    } else {
      // The database sent no usable snapshot: fall back to a full re-read.
      const fresh = await loadView(userId, req);
      version = fresh.market.version;
      outcomes = fresh.outcomes;
    }
    await backoff(attempt);
  }
  throw BUSY_ERROR();
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (request.method !== "POST") return json(405, { error: "method not allowed", code: "JM405" });

  try {
    const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get("Authorization") ?? "")?.[1];
    if (!token) throw new TradeError(401, "JM401", "not authenticated");
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    if (authError || !auth.user) throw new TradeError(401, "JM401", "not authenticated");

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new TradeError(400, "JM400", "request body must be valid JSON");
    }
    return await executeTrade(auth.user.id, parseTradeRequest(body));
  } catch (e) {
    if (e instanceof TradeError) return json(e.status, { error: e.message, code: e.code });
    console.error(`trade: unexpected error: ${e instanceof Error ? e.message : String(e)}`);
    return json(500, { error: "trade failed", code: "JM500" });
  }
});
