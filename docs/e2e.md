# Synthetic end-to-end correctness suite

`e2e/` drives the real JollyMarket UI with headless Playwright against the production Supabase
project, checks every money/pricing step against independent recomputation (read-only SQL +
`lmsr.ts`/`standings.ts`), cleans up everything it created, and proves with a read-only audit that
nothing remains. It runs on demand (not in CI) and grows as bugs and edge cases are found.

No app code is modified by the suite; a discovered app bug stays in the suite as a failing check
with its expected/actual values and evidence screenshot, so the run reports it until it is fixed.

## How to run

Credentials come from `.env` / `.env.local` (never printed, never committed):

| Variable | Used for |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` or `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `SUPABASE_PUBLISHABLE_KEY` | the browser session + Edge Function calls (public keys) |
| `SUPABASE_SECRET_KEY` | **only** Storage object removal and the two purge RPCs (`purge_synthetic_jolly`, `purge_synthetic_users`) |
| `SUPABASE_DIRECT_CONNECTION_STRING` | **only** read-only `SELECT`s (the connection sets `default_transaction_read_only`/`session characteristics as read only` and refuses non-`SELECT`/`WITH` statements) |

```bash
# 1. A dev server with the app env (any port; 3300 is used here so it doesn't collide with 3000/3100)
npx next dev -p 3300

# 2. Full synthetic run (E2E_BASE_URL defaults to http://localhost:3300)
npm run e2e:synthetic
#   E2E_HEADED=1 npm run e2e:synthetic   # watch the browser

# 3. Standalone cleanup for one run id (safe to run even if the run already cleaned up)
npm run e2e:cleanup -- 20261218-075456-1cch

# 4. Sweep leftovers from crashed runs older than N hours (default 24)
npm run e2e:cleanup -- --sweep --hours 24
```

`npm run e2e:synthetic` exits `0` only when every check passes and the artifact audit is zero.
The report is written to `e2e/reports/<runId>.md` + `.json`, with failure screenshots under
`e2e/reports/<runId>/`. `e2e/reports/latest.md` (committed) is a copy of the latest run.

## Safety model

Production is shared with real users, so the suite is restricted by construction:

- **Synthetic patterns only.** It creates one Jolly named `[E2E] <runId>` (run id like
  `20261218-075456-1cch`) and users `e2e+<runId>-<owner|alice|bob|carol|outsider>@jollymarket.fyi`
  with display names `E2E <last4> <persona>` and internal usernames generated from their emails. The purge RPCs themselves refuse anything else
  (`[E2E] %` Jollies, `^e2e\+[a-z0-9-]+@jollymarket\.fyi$` users), and the docs guarantee the real
  `[TEST] Cookie Club` tenant and real users are never touched. `e2e/lib/admin.ts` re-checks the
  patterns before calling them.
- **Service role is cleanup-only.** The secret key is used for three things: `storage.from("evidence").remove(paths)`,
  `purge_synthetic_jolly(p_jolly)`, `purge_synthetic_users(p_users, p_anon_ids)`. Storage objects are
  removed through the Storage API first because direct SQL deletes on `storage.objects` are blocked.
- **Read-only SQL for verification.** All independent expectations and the audit come through
  `ReadOnlyDb`, which serialises queries, forces a read-only session, and rejects anything other
  than a `SELECT`/`WITH`.
- **Pinned anon ids.** Each browser context runs an init script setting `localStorage.jm_anon_id`
  to a deterministic UUID derived from `runId` + persona, so signed-out analytics events
  (`invite_viewed`) can be purged and audited by `anon_id`. `purge_synthetic_users` deletes
  `analytics_events` by `user_id` or `anon_id`, then the auth users (profiles and synthetic rows
  cascade; the Jolly is purged first so ledger FK `ON DELETE RESTRICT` never blocks it).
- **Cleanup always runs.** The scenario is wrapped in `try/finally`; a critical step throwing
  (e.g. the app is down or sign-up fails) still reaches `cleanupRun` + `auditRun`. Non-critical
  trade/settlement steps record failures and continue.
- **No writes outside the RPCs.** Every mutation is a real UI action calling the app's own RPCs or
  Edge Function; the only direct SQL calls are `SELECT`s. Users' passwords are random per run and
  never written to the report.

## What a run does (steps)

| Step | What it exercises |
|---|---|
| S01–S02 | Owner signs up at `/signup`; creates `[E2E] <runId>` via `/app`; checks treasury −100, ledger grant pair, `default_b` = 25 |
| S03 | Owner creates a max-2 invite (no expiry) and a plain invite (7d) on `/members`; reads their URLs |
| S04–S06 | Alice and Bob sign up through the invite landing (signed out → sign up → Join), consuming the max-2 link's 2 uses; Carol is refused on the third use (dead-end page + direct `accept_invite` → `JM409`) and joins via the plain link; alice revisiting as a member sees "You're already in" without consuming a use; balances 100 each, treasury −400, Σ = 0 |
| S07–S08 | Owner revokes the plain link; revoked and unknown links dead-end; a synthetic outsider signs up without an invite, sees the empty `/app`, and gets HTTP 404 on the Jolly URL; signed-out `/app` redirects to `/login?next=/app` |
| S09 | Owner grants Alice a 7-day market-maker grant in the UI; plain member Bob opening `/new` sees the "Market makers only" gate |
| S10–S12 | Alice creates a 3-outcome market on `/new`; owner creates a binary market with 30% opening (prices 0.30 exact) and a second binary market to cancel later; initial `q`, `b = 25`, version 0 and zero market accounts verified |
| S13–S15 | 16 trades across the 3 markets via the modal UI (buys, partial sells, sell-all via Max, quick +5/+1): for every trade the expected quote is recomputed with `quoteBuy`/`quoteSell`, and the trade row, shares (≤ 1e-9), q delta on the traded outcome only, version, balances, ledger pair (`ref_id` = trade id), positions/`avg_cost`, UI success text, header balance and displayed prices are verified; the modal's "Who's holding" matches DB positions |
| S16 | Overspend blocked in the UI; direct trade Edge Function probes: 402 over balance, 400 non-cent amount, 400/404 non-member, 409 oversell, 401 missing JWT, 405 GET — all side-effect free; Bob cannot open the resolve page |
| S17 | Per market: `priceHistory` replay from `initial_q` ends at DB prices, Σ trade costs vs `C(q_end) − C(q0)` within `0.01 × sells` (rounding never favors the trader), market account = Σ signed costs, trade ledger rows = Σ costs, balanced txns |
| S18 | Standings page/table, Standings card, header rank chip, board sidebar leaderboard, `/app` card rank, Members balances and header balance all match `currentStandings` computed from DB rows |
| S19 | Owner resolves the binary market as Yes with a markdown write-up (heading/bold/nofollow link rendered) and an uploaded small PNG evidence file (hash, size, Storage object, signed-URL image); payouts = `round(shares, 2)` per winning holder, winning positions zeroed, market account swept to treasury (ends 0), Σ = 0, market-maker loss ≤ `maxSubsidy(q0, b)`, UI shows Resolved + Paid out + evidence; trade on a resolved market → 409 |
| S20 | Market-author member Alice resolves her multi market as Green (same payout/invariant checks) |
| S21 | Owner cancels the third market via the resolve page; refunds = `max(0, net cost)` per trader, all positions zeroed, market account 0, sweep, Σ = 0, UI shows the cancelled banner + reason; trade on a cancelled market → 409 |
| S22 | Final money invariants: every account balance = its ledger sum, every user = 100 + Σ non-grant ledger, balances non-negative, Σ Jolly = 0, settled market accounts 0, no outstanding positions |
| S23 | Post-settlement standings = cash; analytics events recorded for `signup_completed`, `jolly_created`, `invite_accepted`, `trade_completed`, `market_resolved`, `market_cancelled`, `market_created`, `standings_viewed`, `invite_viewed` (incl. pinned anon ids), `invite_link_created`, `market_maker_granted`, `evidence_uploaded` |
| S24–S25 | Cleanup in `finally` (Storage removal, purge Jolly, purge users) and the read-only artifact audit (zero rows in every table) |

## Liquidity and stress runs

Two standalone, API-level runs (no browser, no app server) sit beside the UI suite. They use the same
synthetic patterns (`[E2E] <runId>` Jolly, `e2e+<runId>-uNN@jollymarket.fyi` members), the same
`trade` Edge Function and RPCs, read-only SQL for verification, and the same purge + artifact audit
(`npm run e2e:cleanup -- <runId>` works for a crashed run). Each writes its own report and refreshes its own
committed copy (`e2e/reports/latest-b-sweep.md`, `latest-stress.md`); an aborted run leaves the
`latest*` files alone. Shared setup lives in `e2e/lib/synth.ts`; their feature lists are
`B_SWEEP_FEATURES` / `STRESS_FEATURES` in `e2e/coverage.ts`, so the UI suite's matrix is unchanged.

```bash
npm run e2e:b-sweep   # ~25 s: same 22-trade script at b = 5, 25, 100, 400
npm run e2e:stress    # ~30 s (+ up to a few minutes if Supabase Auth rate-limits the 10 sign-ups)
```

**Service role, beyond cleanup.** `b` and the starting balance have no app-level setter (a market copies
`jollies.default_b` when created; members get `jollies.starting_balance` when they join). These runs
set both on their own `[E2E]` Jolly with the service role (`Fixture.setJolly`, refused for any other
Jolly) so markets with different `b` exist and members can afford to saturate a market. Those updates and the
purge RPCs are the only service-role writes; everything else is a real RPC or Edge Function call.

| Run | Step | What it exercises |
|---|---|---|
| `b-sweep` | L01 | Ten members; four binary markets opening at 0.50 with b = 5, 25, 100, 400 |
| | L02 | The same 22 trades (buys, partial/full sells, a round trip) on every market; each trade's status, tokens, shares and prices-after are recomputed with `quoteBuy`/`quoteSell` (a sell whose proceeds floor to 0 must be rejected with 400) |
| | L03 | DB `q` and prices = replay; version, Σ signed shares, positions, market account, ledger pairs; worst-case market-maker loss ≤ `b·ln 2` |
| | L04 | Larger `b` ⇒ strictly smaller first-trade and mean price moves. The report tabulates the price path and impact per `b` |
| `stress` | X01 | Ten members (owner 100 tokens, others 2000); six markets: b = 25 ×3, b = 1, b = 5, b = 5 with three outcomes |
| | X02 | Nine members buy 5 tokens of YES at the same instant, three rounds. Responses must be 200 or 409; the committed buys, ordered by price-after, must equal a serial `quoteBuy` replay; version = successes; `q` = Σ shares; 409s cost nothing |
| | X03 | One member fires six parallel 30-token buys with 100 tokens: at most ⌊100/30⌋ succeed and the balance never goes negative |
| | X04 | One member fires five parallel sells of 40% of a position: one or two succeed; position and balance reconcile |
| | X05 | Nine members × three waves of random buys and sells on both outcomes; money and position invariants hold afterwards |
| | X06 | Cent boundaries: buy 0.01 and sell it back returns 0.01 and the original `q`; a sub-cent-proceeds sell is refused; selling `held + 1e-10` snaps to the holding, `held + 1e-6` is refused (409); an exact-balance buy empties the account to 0.00; one cent more is 402 with no side effects; sub-cent amounts are 400 |
| | X07–X09 | Saturation. b = 1: one 900-token buy makes prices exactly `[1, 0]`, both sides are probed, and selling back returns the stake (≥ 899.98) and 50/50. b = 5: ramp to YES = 1, NO ≈ 1e-72; buy the near-impossible side (0.01 tokens buys ≈ 800 shares); a 1000-token NO buy flips the market. 3 outcomes: Alpha → 1 and trades on Beta/Gamma. Every probe must be a clean 200 or 4xx (never 5xx); a 200 has finite quantities, prices in [0, 1] summing to 1 and the right `q` delta; a rejection leaves version and `q` untouched |
| | X10 | Resolve four stressed markets and cancel two: payouts = `round(shares, 2)`, refunds = `max(0, net cost)`, no open positions, treasury absorbs cash − paid, resolved-market loss ≤ `maxSubsidy` + rounding, market accounts swept to 0 |
| | X11 | Whole-Jolly invariants: Σ = 0, balance = ledger, balanced pairs, no negative balances, no open positions |

### Observations (not failures)

These passed their checks but are behaviours worth knowing; the latest numbers are in the reports.

- **Contention is visible.** With nine members trading one market at the same instant only 3–5 trades
  commit per round and the rest get `409 the market is busy` after the Edge Function's three
  attempts (`MAX_ATTEMPTS`, no backoff); a 27-request mixed storm saw 13–17 busy responses. No state
  is ever corrupted, but a simultaneous crowd sees many "try again" errors. Backoff with jitter or more
  attempts would reduce them.
- **A buy at an extreme price is refused (message fixed).** Once a leader is ahead by ~36·b shares (~900 at
  b = 25) its price is within float precision of 1, a buy yields `shares == tokens`, and `apply_trade`'s
  `tokens < shares` bound refuses it. `quoteBuy` now raises "that outcome is already priced at 100%, so
  buying it can't earn anything" (trade panel and Edge Function), instead of `quote outside price bounds`.
- **Dust positions cannot be sold.** A position worth under one cent is refused (`too small to sell`),
  including when a price swing, not a small holding, made it worthless; it can only be settled by resolution.
- **Cancel can cost the treasury more than the subsidy bound.** Refunds are `max(0, net cost)` per trader
  (ADR-006), so a trader who sold at a profit keeps it while everyone else is refunded: the 3-outcome
  market's cancel paid 691.52 from 669.94 of cash (treasury −21.58, against `b·ln 3 = 5.5`). Resolution stays inside the bound.
- **Sell proceeds are floored per trade.** A round trip across the whole b = 1 curve (900-token stake) came back
  as 899.99; rounding never favours the trader.

## Coverage matrix

Coverage is declared once in `e2e/coverage.ts` as a list of features:

```ts
{ id: "edge:trade-402", area: "edge", title: "trade 402 insufficient balance" }
```

Area prefixes are `route`, `rpc`, `edge` (Edge Function outcomes), `invariant`, `lmsr`,
`settlement`, `standings`, `ui`, `analytics` and `ops`. Every step names the feature ids it covers
(`h.step("S16", "title", ["edge:trade-402", ...], fn)`); an undeclared id is rejected before the run.

The report lists each feature with the steps that cover it and one of:

- **covered** — at least one step exercised it and every step covering it passed;
- **covered — failing step** — a step covering it failed (see that step's checks);
- **uncovered** — no step exercises it yet (the backlog; leave the entry in place).

A run reports both totals (`featuresCovered` and `featuresPassing`, e.g. 95 covered / 75 passing).
Uncovered ids in the latest run: `route:login`, `route:magic-link`, `route:password-reset`,
`route:landing`, `rpc:revoke_market_maker`, `edge:trade-409-close-time`,
`edge:trade-stale-retry`, `ui:rank-toast`, `ui:realtime`.

## Adding a scenario or check when a bug is found

1. Add a feature entry to `e2e/coverage.ts` if the surface isn't declared yet (keep ids stable).
2. Add the reproduction to the matching step in `e2e/synthetic.ts`, or add a new `h.step(...)`.
   Use real UI actions for user behaviour (`page.getByRole`, visible labels) and independent
   expectations from DB rows + `lmsr.ts`/`standings.ts` — never assert whatever the app currently
   returns.
3. Use `h.check(label, actual, expected, { tol })` for values (records expected/actual even when
   passing), `h.ok(label, cond, detail)` for booleans. A failed check does not throw; the step
   continues and screenshots every open page (`e2e/reports/<runId>/<stepId>-<actor>.png`).
   Reserve `{ critical: true }` for steps the rest of the scenario depends on.
4. Keep data synthetic: the Jolly name `[E2E] <runId>`, emails from `emailOf`, anon ids from
   `anonIdOf`, and add new tables to `auditRun` in `e2e/lib/admin.ts` if the run writes to them.
5. Leave a real app bug as a failing check with its expected/actual evidence; once the lead fixes
   it, re-run — the check turns green without changing the expectation.
6. Run `npx eslint e2e && npx tsc --noEmit`, then `npm run e2e:synthetic` and confirm the audit is
   all zero.

## Reports

`e2e/reports/<runId>.json` and `.md` contain the summary, per-step checks with expected/actual
(tolerances noted), the coverage matrix, cleanup summary, the artifact audit table and step
timings. `e2e/reports/latest.md` is the committed copy of the newest run; per-run reports, JSON
and screenshots are gitignored (`e2e/reports/.gitignore`).

## Latest results

Run `20261218-075456-1cch` — 2026-12-18, base URL `http://localhost:3300` (local dev server,
production Supabase project), 39.0 s.

- **Steps:** 22 / 25 passed
- **Checks:** 712 / 716 passed (4 failed, all one app bug)
- **Coverage:** 95 / 104 features covered, 75 passing, 9 uncovered
- **Cleanup:** 1 Jolly purged (56 ledger rows), 5 synthetic users purged, 1 evidence object removed, 0 errors
- **Artifact audit (read-only SQL), all zero:**

| Table | Rows left |
|---|---|
| jollies | 0 |
| accounts | 0 |
| memberships | 0 |
| markets | 0 |
| outcomes | 0 |
| trades | 0 |
| positions | 0 |
| ledger_entries | 0 |
| invites | 0 |
| resolutions | 0 |
| resolution_evidence | 0 |
| market_maker_grants | 0 |
| profiles | 0 |
| auth.users | 0 |
| analytics_events | 0 |
| storage.objects (`evidence`, by Jolly prefix) | 0 |

### App bug found by this run

**`resolve_market` leaves losing positions open.** The resolution loop only zeroes positions on the
winning outcome (`supabase/migrations/20261218000200_rpcs.sql`, `resolve_market`); positions on
losing outcomes keep their `shares` after the market is resolved.

- Evidence (S19 binary resolved as Yes): losing holder bob keeps a `No` position of ≈ 11.75 shares
  in `positions`; (S20 multi resolved as Green): three losing positions (Red ≈ 19.66 and ≈ 8.11,
  Blue ≈ 28.06) remain.
- User-visible (S19): as the losing holder, opening the settled market's modal still shows a
  stale **"Your position"** block (`11.75 No @ … worth 0.00`) even though the market is settled and
  the Trade panel says "This market is settled."; the board tile likewise shows a "You: …" footer.
- Expected: resolving a market should zero **all** positions for that market (winners paid
  `round(shares, 2)` as today, losers set to `shares = 0`) so settled markets have no open
  positions; cancelling already zeroes all positions of the market.
- Failing checks in the latest report: S19 "resolve binary: all positions zeroed after resolution"
  and "settled binary modal shows no stale 'Your position' for loser bob", S20 "resolve multi:
  all positions zeroed after resolution", S22 "outstanding positions zero in resolved/cancelled
  markets".
