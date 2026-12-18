/**
 * Functional-coverage matrix: every feature the product promises, declared once. Steps name the
 * features they exercise (`h.step(id, title, covers, fn)`); the report marks each feature covered
 * (and passing) or uncovered. Uncovered entries are the backlog for new scenarios — keep them here
 * rather than deleting them, so gaps stay visible.
 */
export type FeatureArea = "route" | "rpc" | "edge" | "invariant" | "lmsr" | "settlement" | "standings" | "ui" | "analytics" | "ops";

export interface Feature {
  id: string;
  area: FeatureArea;
  title: string;
}

const OPS: Feature[] = [
  { id: "ops:cleanup", area: "ops", title: "Evidence removal + purge_synthetic_jolly + purge_synthetic_users" },
  { id: "ops:audit", area: "ops", title: "Read-only artifact audit: zero rows left" },
];

/**
 * Features of the standalone API-level runs (`e2e/b-sweep.ts`, `e2e/stress.ts`), each scoped to its
 * own report. The full suite's matrix below is unchanged, so `edge:trade-stale-retry` stays listed as
 * uncovered there while `npm run e2e:stress` covers it.
 */
export const B_SWEEP_FEATURES: readonly Feature[] = [
  { id: "lmsr:b-sweep", area: "lmsr", title: "Identical trade script at b = 5/25/100/400: replay matches, market-maker loss ≤ b·ln 2, smaller moves at larger b" },
  ...OPS,
];

export const STRESS_FEATURES: readonly Feature[] = [
  { id: "edge:trade-stale-retry", area: "edge", title: "trade stale-quote retry under concurrency" },
  { id: "inv:concurrent-buys", area: "invariant", title: "Parallel buys on one market serialize: version = successes, q = Σ shares, same prices as a serial replay" },
  { id: "inv:double-spend", area: "invariant", title: "Parallel buys by one user can never overspend the balance" },
  { id: "inv:oversell", area: "invariant", title: "Parallel sells by one user can never sell more than held" },
  { id: "inv:storm", area: "invariant", title: "Mixed buy/sell storm on both outcomes keeps every money and position invariant" },
  { id: "lmsr:saturation", area: "lmsr", title: "Prices ≈ 0/1 (b = 1, 5; binary and 3-outcome): finite quotes, clean rejections, no side effects" },
  { id: "lmsr:dust", area: "lmsr", title: "Cent boundaries: 0.01 round trip, exact-balance buy, balance + 0.01 → 402, share epsilon" },
  { id: "settle:saturated", area: "settlement", title: "Resolve and cancel saturated markets: payouts, sweep to 0, Σ = 0, loss ≤ subsidy" },
  ...OPS,
];

export const FEATURES: readonly Feature[] = [
  // Routes and gates
  { id: "route:signup", area: "route", title: "/signup creates an account (plain and via invite next=)" },
  { id: "route:app", area: "route", title: "/app empty state + create-Jolly form" },
  { id: "route:invite-valid", area: "route", title: "/invite/[code] valid preview (signed out → sign up → Join)" },
  { id: "route:invite-member", area: "route", title: "/invite/[code] when already a member" },
  { id: "route:invite-invalid", area: "route", title: "/invite/[code] dead end for used-up / revoked links" },
  { id: "route:invite-not-found", area: "route", title: "/invite/[code] unknown code" },
  { id: "route:board", area: "route", title: "/j/[id] board + market modal (?m=)" },
  { id: "route:members", area: "route", title: "/j/[id]/members" },
  { id: "route:new", area: "route", title: "/j/[id]/new market form" },
  { id: "route:new-gate", area: "route", title: "/j/[id]/new market-makers-only gate" },
  { id: "route:standings", area: "route", title: "/j/[id]/standings" },
  { id: "route:resolve", area: "route", title: "/j/[id]/m/[mid]/resolve (resolve + cancel)" },
  { id: "route:resolve-gate", area: "route", title: "Resolve page refuses non-author members" },
  { id: "route:jolly-404", area: "route", title: "Non-member gets 404 for a Jolly URL" },
  { id: "proxy:auth-gate", area: "route", title: "Signed-out visit to /j/* redirects to /login?next=" },
  { id: "route:login", area: "route", title: "/login password sign-in" },
  { id: "route:magic-link", area: "route", title: "Magic link + /auth/callback" },
  { id: "route:password-reset", area: "route", title: "/forgot-password + /reset-password" },
  { id: "route:landing", area: "route", title: "Landing page CTAs" },

  // RPCs
  { id: "rpc:create_jolly", area: "rpc", title: "create_jolly: Jolly + treasury + owner seeded 100" },
  { id: "rpc:create_invite", area: "rpc", title: "create_invite (max uses, expiry)" },
  { id: "rpc:revoke_invite", area: "rpc", title: "revoke_invite" },
  { id: "rpc:invite_preview", area: "rpc", title: "invite_preview (anon)" },
  { id: "rpc:accept_invite", area: "rpc", title: "accept_invite: membership + grant, use_count" },
  { id: "rpc:accept_invite-refused", area: "rpc", title: "accept_invite refuses a used-up link (JM409)" },
  { id: "rpc:grant_market_maker", area: "rpc", title: "grant_market_maker (temporary)" },
  { id: "rpc:revoke_market_maker", area: "rpc", title: "revoke_market_maker" },
  { id: "rpc:create_market-binary", area: "rpc", title: "create_market binary with opening price" },
  { id: "rpc:create_market-multi", area: "rpc", title: "create_market multiple choice (by a granted market maker)" },
  { id: "rpc:apply_trade", area: "rpc", title: "apply_trade (via the trade function)" },
  { id: "rpc:resolve_market", area: "rpc", title: "resolve_market (creator and market author)" },
  { id: "rpc:cancel_market", area: "rpc", title: "cancel_market" },
  { id: "rpc:add_resolution_evidence", area: "rpc", title: "add_resolution_evidence + Storage upload" },
  { id: "rpc:track_event", area: "rpc", title: "track_event (signed in and signed out)" },

  // Edge Function outcomes
  { id: "edge:trade-200-buy", area: "edge", title: "trade 200 buy" },
  { id: "edge:trade-200-sell", area: "edge", title: "trade 200 sell (partial and all)" },
  { id: "edge:trade-400", area: "edge", title: "trade 400 bad input" },
  { id: "edge:trade-401", area: "edge", title: "trade 401 missing JWT" },
  { id: "edge:trade-402", area: "edge", title: "trade 402 insufficient balance" },
  { id: "edge:trade-404", area: "edge", title: "trade 404 for a non-member" },
  { id: "edge:trade-405", area: "edge", title: "trade 405 non-POST" },
  { id: "edge:trade-409-shares", area: "edge", title: "trade 409 selling more than held" },
  { id: "edge:trade-409-closed", area: "edge", title: "trade 409 on a settled market" },
  { id: "edge:trade-409-close-time", area: "edge", title: "trade 409 after close_time" },
  { id: "edge:trade-stale-retry", area: "edge", title: "trade stale-quote retry under concurrency" },

  // Money invariants
  { id: "inv:conservation", area: "invariant", title: "Σ balances in a Jolly = 0" },
  { id: "inv:balance-eq-ledger", area: "invariant", title: "Every balance = Σ its ledger rows" },
  { id: "inv:txn-pairs", area: "invariant", title: "Every ledger txn is two rows summing to 0" },
  { id: "inv:treasury-mint", area: "invariant", title: "Treasury = −starting balance × members before trading" },
  { id: "inv:user-nonneg", area: "invariant", title: "User balances never negative" },
  { id: "inv:trade-ledger", area: "invariant", title: "Trade: ledger pair with ref_id = trade id, balance deltas = ±tokens" },
  { id: "inv:q-delta", area: "invariant", title: "Trade moves q only on the traded outcome by exactly the shares" },
  { id: "inv:version", area: "invariant", title: "markets.version increments per trade/settlement" },
  { id: "inv:positions", area: "invariant", title: "Positions shares + avg_cost after buys and sells" },
  { id: "inv:market-account", area: "invariant", title: "Market account = Σ signed trade costs while open" },
  { id: "inv:no-side-effects", area: "invariant", title: "Rejected trades leave balances, q and version untouched" },

  // Pricing (lmsr.ts)
  { id: "lmsr:initial-q", area: "lmsr", title: "initial q / opening price (0.30 exact), uniform multi" },
  { id: "lmsr:b-default", area: "lmsr", title: "b materialized = DEFAULT_B (25)" },
  { id: "lmsr:quote-buy", area: "lmsr", title: "quoteBuy: exact tokens, shares within 1e-9" },
  { id: "lmsr:quote-sell", area: "lmsr", title: "quoteSell: proceeds floored to the cent" },
  { id: "lmsr:replay", area: "lmsr", title: "priceHistory replay from initial_q ends at DB prices" },
  { id: "lmsr:telescoping", area: "lmsr", title: "Σ trade costs = C(q_end) − C(q0) within floor rounding" },
  { id: "lmsr:mm-loss-bound", area: "lmsr", title: "Market-maker loss ≤ maxSubsidy(q0, b)" },
  { id: "lmsr:subsidy-ui", area: "lmsr", title: "/new shows maxSubsidy for the chosen opening" },

  // Settlement
  { id: "settle:payouts", area: "settlement", title: "Payout = round(shares, 2) per winning holder" },
  { id: "settle:winners-zeroed", area: "settlement", title: "Winning positions zeroed on resolution" },
  { id: "settle:losers-zeroed", area: "settlement", title: "Losing positions zeroed on resolution" },
  { id: "settle:sweep", area: "settlement", title: "Market account swept to treasury, ends at 0" },
  { id: "settle:refunds", area: "settlement", title: "Cancel refunds max(0, net cost) per trader" },
  { id: "settle:cancel-zeroed", area: "settlement", title: "Cancel zeroes all positions" },

  // Standings
  { id: "standings:current", area: "standings", title: "Standings page = currentStandings(DB rows)" },
  { id: "standings:settled", area: "standings", title: "After settlement net worth = cash" },

  // UI surfaces
  { id: "ui:header-balance", area: "ui", title: "Header balance" },
  { id: "ui:header-rank", area: "ui", title: "Header rank chip" },
  { id: "ui:standings-card", area: "ui", title: "Standings 'your card' rank" },
  { id: "ui:board-leaderboard", area: "ui", title: "Board sidebar standings" },
  { id: "ui:app-card-rank", area: "ui", title: "/app Jolly card '#r of n'" },
  { id: "ui:members-list", area: "ui", title: "Members page balances" },
  { id: "ui:invite-panel", area: "ui", title: "Invite panel: create, list, revoke" },
  { id: "ui:mm-panel", area: "ui", title: "Market makers panel: grant 7 days" },
  { id: "ui:trade-panel", area: "ui", title: "Trade panel buy/sell + success text" },
  { id: "ui:trade-max", area: "ui", title: "Sell all via Max" },
  { id: "ui:trade-quick", area: "ui", title: "Quick amount buttons (+5, +1)" },
  { id: "ui:overspend", area: "ui", title: "Overspend blocked in the trade panel" },
  { id: "ui:prices", area: "ui", title: "Displayed outcome prices = prices(q, b)" },
  { id: "ui:whos-holding", area: "ui", title: "Market modal 'Who's holding'" },
  { id: "ui:evidence", area: "ui", title: "Evidence upload, SHA-256, signed-URL preview" },
  { id: "ui:markdown", area: "ui", title: "Write-up markdown rendering (links nofollow)" },
  { id: "ui:resolved", area: "ui", title: "Resolved banner + Paid out" },
  { id: "ui:cancelled", area: "ui", title: "Cancelled banner + reason" },
  { id: "ui:rank-toast", area: "ui", title: "Rank toast after own trade" },
  { id: "ui:realtime", area: "ui", title: "Realtime updates from another member's trade" },

  // Analytics
  { id: "analytics:signup_completed", area: "analytics", title: "signup_completed" },
  { id: "analytics:jolly_created", area: "analytics", title: "jolly_created" },
  { id: "analytics:invite_accepted", area: "analytics", title: "invite_accepted" },
  { id: "analytics:invite_viewed", area: "analytics", title: "invite_viewed (signed out, pinned anon id)" },
  { id: "analytics:trade_completed", area: "analytics", title: "trade_completed" },
  { id: "analytics:market_created", area: "analytics", title: "market_created" },
  { id: "analytics:market_resolved", area: "analytics", title: "market_resolved" },
  { id: "analytics:market_cancelled", area: "analytics", title: "market_cancelled" },
  { id: "analytics:standings_viewed", area: "analytics", title: "standings_viewed" },
  { id: "analytics:other", area: "analytics", title: "invite_link_created, market_maker_granted, evidence_uploaded" },

  // Operations
  { id: "ops:cleanup", area: "ops", title: "Evidence removal + purge_synthetic_jolly + purge_synthetic_users" },
  { id: "ops:audit", area: "ops", title: "Read-only artifact audit: zero rows left" },
];
