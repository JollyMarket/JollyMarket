# Synthetic E2E run `20261218-075456-1cch`

- Base URL: http://localhost:3300 · Supabase: ftnbnbvysnaacadjwqix.supabase.co
- Started 2026-12-18T07:54:56.197Z · 39.0 s
- Steps: **22/25 passed** · Checks: **712/716 passed**, 4 failed
- Coverage: **95/104 features covered**, 75 passing, 9 uncovered
- Artifact audit: **0 rows left**

## Failures

| Step | Check | Expected | Actual |
|---|---|---|---|
| S19 | "resolve binary: all positions zeroed after resolution" | [] | [["69d56cdb-fcc4-478b-afca-383325f56fe9","e4c9dedf-68ff-4603-835d-a7d66fd4728d",11.7463693326427]] |
| S19 | "settled binary modal shows no stale 'Your position' for loser bob" | 0 | 1 |
| S20 | "resolve multi: all positions zeroed after resolution" | [] | [["dec4bafc-cf97-4e53-b705-53bdd4670ced","df52ce5a-41c3-41f9-bae2-f352022cc666",8.10904649805341],["69d56cdb-fcc4-478b-afca-383325f56fe9","9c5a61c9-25ba-403b… |
| S22 | "outstanding positions zero in resolved/cancelled markets" | 0 | 4 |

## Steps

| Step | Title | Result | Checks | Time |
|---|---|---|---|---|
| S01 | "Owner signs up at /signup" | pass | 4/4 | 0.8 s |
| S02 | "Owner creates [E2E] Jolly from /app" | pass | 11/11 | 0.5 s |
| S03 | "Owner creates a max-2 invite and an unlimited invite on /members" | pass | 4/4 | 0.8 s |
| S04 | "Alice joins via the max-2 invite (sign up → Join)" | pass | 10/10 | 1.2 s |
| S05 | "Bob joins via the second use of the max-2 invite" | pass | 10/10 | 1.0 s |
| S06 | "Carol is refused on the used-up max-2 link (dead end + JM409), then joins via the plain link" | pass | 11/11 | 1.2 s |
| S07 | "Owner revokes the plain link; revoked + unknown links dead-end; signed-out /app redirects to /login" | pass | 4/4 | 0.8 s |
| S08 | "Outsider signs up (no invite) and cannot open the Jolly URL" | pass | 4/4 | 0.5 s |
| S09 | "Owner grants Alice a 7-day market-maker grant; plain member Bob sees the /new gate" | pass | 5/5 | 0.7 s |
| S10 | "Granted market maker Alice creates a 3-outcome market on /new" | pass | 8/8 | 0.6 s |
| S11 | "Owner creates a 30%-opening binary market and a second binary market to cancel" | pass | 11/11 | 1.1 s |
| S12 | "Initial q, prices and accounts verified for all three markets" | pass | 12/12 | 0.1 s |
| S13 | "Binary market: 7 trades (buys, sells, quick buttons), each verified against lmsr quotes and DB rows" | pass | 173/173 | 10.0 s |
| S14 | "Multiple-choice market: 5 trades verified against lmsr quotes" | pass | 125/125 | 5.7 s |
| S15 | "Cancel-me market: 4 trades including a sell-all via Max" | pass | 98/98 | 4.8 s |
| S16 | "Negative paths: UI overspend blocked; direct function 402/400/401/405/409-share/404; gates" | pass | 20/20 | 1.6 s |
| S17 | "Per-market LMSR invariants: priceHistory replay, telescoping cost, market account = Σ trade costs" | pass | 24/24 | 0.3 s |
| S18 | "Standings page, header rank chip, board leaderboard, /app card and Members balances match currentStandings" | pass | 38/38 | 1.0 s |
| S19 | "Owner resolves the binary market as Yes with a markdown write-up and an uploaded PNG evidence file" | fail | 32/34 | 2.0 s |
| S20 | "Market-author member Alice resolves her multiple-choice market as Green" | fail | 18/19 | 1.2 s |
| S21 | "Owner cancels the third market via the resolve page; refunds = max(0, net cost)" | pass | 14/14 | 1.0 s |
| S22 | "Final money invariants: every user balance = 100 + Σ ledger, settled market accounts 0, Σ jolly = 0" | fail | 21/22 | 0.2 s |
| S23 | "Post-settlement standings equal cash; analytics events recorded for every funnel step" | pass | 34/34 | 0.5 s |
| S24 | "Cleanup: remove evidence objects, purge synthetic Jolly and users" | pass | 4/4 | 0.5 s |
| S25 | "Artifact audit (read-only SQL): zero rows for the run" | pass | 17/17 | 0.3 s |

## Coverage matrix

| Area | Feature | Steps | Status |
|---|---|---|---|
| route | `route:signup` /signup creates an account (plain and via invite next=) | S01, S04, S08 | ✅ covered |
| route | `route:app` /app empty state + create-Jolly form | S02, S08 | ✅ covered |
| route | `route:invite-valid` /invite/[code] valid preview (signed out → sign up → Join) | S04, S05, S06 | ✅ covered |
| route | `route:invite-member` /invite/[code] when already a member | S04 | ✅ covered |
| route | `route:invite-invalid` /invite/[code] dead end for used-up / revoked links | S06, S07 | ✅ covered |
| route | `route:invite-not-found` /invite/[code] unknown code | S07 | ✅ covered |
| route | `route:board` /j/[id] board + market modal (?m=) | S13 | ✅ covered |
| route | `route:members` /j/[id]/members | S03 | ✅ covered |
| route | `route:new` /j/[id]/new market form | S10, S11 | ✅ covered |
| route | `route:new-gate` /j/[id]/new market-makers-only gate | S09 | ✅ covered |
| route | `route:standings` /j/[id]/standings | S18, S23 | ✅ covered |
| route | `route:resolve` /j/[id]/m/[mid]/resolve (resolve + cancel) | S19, S20, S21 | ❌ failing |
| route | `route:resolve-gate` Resolve page refuses non-author members | S16 | ✅ covered |
| route | `route:jolly-404` Non-member gets 404 for a Jolly URL | S08 | ✅ covered |
| route | `proxy:auth-gate` Signed-out visit to /j/* redirects to /login?next= | S07 | ✅ covered |
| route | `route:login` /login password sign-in | — | ⬜ uncovered |
| route | `route:magic-link` Magic link + /auth/callback | — | ⬜ uncovered |
| route | `route:password-reset` /forgot-password + /reset-password | — | ⬜ uncovered |
| route | `route:landing` Landing page CTAs | — | ⬜ uncovered |
| rpc | `rpc:create_jolly` create_jolly: Jolly + treasury + owner seeded 100 | S02 | ✅ covered |
| rpc | `rpc:create_invite` create_invite (max uses, expiry) | S03 | ✅ covered |
| rpc | `rpc:revoke_invite` revoke_invite | S07 | ✅ covered |
| rpc | `rpc:invite_preview` invite_preview (anon) | S04 | ✅ covered |
| rpc | `rpc:accept_invite` accept_invite: membership + grant, use_count | S04, S05, S06 | ✅ covered |
| rpc | `rpc:accept_invite-refused` accept_invite refuses a used-up link (JM409) | S06 | ✅ covered |
| rpc | `rpc:grant_market_maker` grant_market_maker (temporary) | S09 | ✅ covered |
| rpc | `rpc:revoke_market_maker` revoke_market_maker | — | ⬜ uncovered |
| rpc | `rpc:create_market-binary` create_market binary with opening price | S11 | ✅ covered |
| rpc | `rpc:create_market-multi` create_market multiple choice (by a granted market maker) | S10 | ✅ covered |
| rpc | `rpc:apply_trade` apply_trade (via the trade function) | S13, S14, S15 | ✅ covered |
| rpc | `rpc:resolve_market` resolve_market (creator and market author) | S19, S20 | ❌ failing |
| rpc | `rpc:cancel_market` cancel_market | S21 | ✅ covered |
| rpc | `rpc:add_resolution_evidence` add_resolution_evidence + Storage upload | S19 | ❌ failing |
| rpc | `rpc:track_event` track_event (signed in and signed out) | S23 | ✅ covered |
| edge | `edge:trade-200-buy` trade 200 buy | S13, S14, S15 | ✅ covered |
| edge | `edge:trade-200-sell` trade 200 sell (partial and all) | S13, S14, S15 | ✅ covered |
| edge | `edge:trade-400` trade 400 bad input | S16 | ✅ covered |
| edge | `edge:trade-401` trade 401 missing JWT | S16 | ✅ covered |
| edge | `edge:trade-402` trade 402 insufficient balance | S16 | ✅ covered |
| edge | `edge:trade-404` trade 404 for a non-member | S16 | ✅ covered |
| edge | `edge:trade-405` trade 405 non-POST | S16 | ✅ covered |
| edge | `edge:trade-409-shares` trade 409 selling more than held | S16 | ✅ covered |
| edge | `edge:trade-409-closed` trade 409 on a settled market | S19, S21 | ❌ failing |
| edge | `edge:trade-409-close-time` trade 409 after close_time | — | ⬜ uncovered |
| edge | `edge:trade-stale-retry` trade stale-quote retry under concurrency | — | ⬜ uncovered |
| invariant | `inv:conservation` Σ balances in a Jolly = 0 | S02, S04, S05, S06, S22 | ❌ failing |
| invariant | `inv:balance-eq-ledger` Every balance = Σ its ledger rows | S13, S17, S22 | ❌ failing |
| invariant | `inv:txn-pairs` Every ledger txn is two rows summing to 0 | S17, S22 | ❌ failing |
| invariant | `inv:treasury-mint` Treasury = −starting balance × members before trading | S02, S04, S05, S06, S22 | ❌ failing |
| invariant | `inv:user-nonneg` User balances never negative | S22 | ❌ failing |
| invariant | `inv:trade-ledger` Trade: ledger pair with ref_id = trade id, balance deltas = ±tokens | S13, S14, S15 | ✅ covered |
| invariant | `inv:q-delta` Trade moves q only on the traded outcome by exactly the shares | S13, S14, S15 | ✅ covered |
| invariant | `inv:version` markets.version increments per trade/settlement | S12, S13, S14, S15 | ✅ covered |
| invariant | `inv:positions` Positions shares + avg_cost after buys and sells | S13, S14, S15 | ✅ covered |
| invariant | `inv:market-account` Market account = Σ signed trade costs while open | S12, S17, S22 | ❌ failing |
| invariant | `inv:no-side-effects` Rejected trades leave balances, q and version untouched | S16 | ✅ covered |
| lmsr | `lmsr:initial-q` initial q / opening price (0.30 exact), uniform multi | S10, S11, S12 | ✅ covered |
| lmsr | `lmsr:b-default` b materialized = DEFAULT_B (25) | S02, S12 | ✅ covered |
| lmsr | `lmsr:quote-buy` quoteBuy: exact tokens, shares within 1e-9 | S13, S14, S15 | ✅ covered |
| lmsr | `lmsr:quote-sell` quoteSell: proceeds floored to the cent | S13, S14, S15 | ✅ covered |
| lmsr | `lmsr:replay` priceHistory replay from initial_q ends at DB prices | S17 | ✅ covered |
| lmsr | `lmsr:telescoping` Σ trade costs = C(q_end) − C(q0) within floor rounding | S17 | ✅ covered |
| lmsr | `lmsr:mm-loss-bound` Market-maker loss ≤ maxSubsidy(q0, b) | S19, S20, S21 | ❌ failing |
| lmsr | `lmsr:subsidy-ui` /new shows maxSubsidy for the chosen opening | S10, S11 | ✅ covered |
| settlement | `settle:payouts` Payout = round(shares, 2) per winning holder | S19, S20 | ❌ failing |
| settlement | `settle:winners-zeroed` Winning positions zeroed on resolution | S19, S20 | ❌ failing |
| settlement | `settle:losers-zeroed` Losing positions zeroed on resolution | S19, S20 | ❌ failing |
| settlement | `settle:sweep` Market account swept to treasury, ends at 0 | S19, S20, S21 | ❌ failing |
| settlement | `settle:refunds` Cancel refunds max(0, net cost) per trader | S21 | ✅ covered |
| settlement | `settle:cancel-zeroed` Cancel zeroes all positions | S21 | ✅ covered |
| standings | `standings:current` Standings page = currentStandings(DB rows) | S18 | ✅ covered |
| standings | `standings:settled` After settlement net worth = cash | S23 | ✅ covered |
| ui | `ui:header-balance` Header balance | S18 | ✅ covered |
| ui | `ui:header-rank` Header rank chip | S18, S23 | ✅ covered |
| ui | `ui:standings-card` Standings 'your card' rank | S18 | ✅ covered |
| ui | `ui:board-leaderboard` Board sidebar standings | S18 | ✅ covered |
| ui | `ui:app-card-rank` /app Jolly card '#r of n' | S18 | ✅ covered |
| ui | `ui:members-list` Members page balances | S18 | ✅ covered |
| ui | `ui:invite-panel` Invite panel: create, list, revoke | S03, S07 | ✅ covered |
| ui | `ui:mm-panel` Market makers panel: grant 7 days | S09 | ✅ covered |
| ui | `ui:trade-panel` Trade panel buy/sell + success text | S13, S14, S15 | ✅ covered |
| ui | `ui:trade-max` Sell all via Max | S15 | ✅ covered |
| ui | `ui:trade-quick` Quick amount buttons (+5, +1) | S13 | ✅ covered |
| ui | `ui:overspend` Overspend blocked in the trade panel | S16 | ✅ covered |
| ui | `ui:prices` Displayed outcome prices = prices(q, b) | S13, S14, S15 | ✅ covered |
| ui | `ui:whos-holding` Market modal 'Who's holding' | S13 | ✅ covered |
| ui | `ui:evidence` Evidence upload, SHA-256, signed-URL preview | S19 | ❌ failing |
| ui | `ui:markdown` Write-up markdown rendering (links nofollow) | S19 | ❌ failing |
| ui | `ui:resolved` Resolved banner + Paid out | S19, S20 | ❌ failing |
| ui | `ui:cancelled` Cancelled banner + reason | S21 | ✅ covered |
| ui | `ui:rank-toast` Rank toast after own trade | — | ⬜ uncovered |
| ui | `ui:realtime` Realtime updates from another member's trade | — | ⬜ uncovered |
| analytics | `analytics:signup_completed` signup_completed | S01, S08, S23 | ✅ covered |
| analytics | `analytics:jolly_created` jolly_created | S02, S23 | ✅ covered |
| analytics | `analytics:invite_accepted` invite_accepted | S04, S05, S23 | ✅ covered |
| analytics | `analytics:invite_viewed` invite_viewed (signed out, pinned anon id) | S04, S07, S23 | ✅ covered |
| analytics | `analytics:trade_completed` trade_completed | S13, S14, S15, S23 | ✅ covered |
| analytics | `analytics:market_created` market_created | S10, S11, S23 | ✅ covered |
| analytics | `analytics:market_resolved` market_resolved | S19, S20, S23 | ❌ failing |
| analytics | `analytics:market_cancelled` market_cancelled | S21, S23 | ✅ covered |
| analytics | `analytics:standings_viewed` standings_viewed | S18, S23 | ✅ covered |
| analytics | `analytics:other` invite_link_created, market_maker_granted, evidence_uploaded | S03, S09, S19, S23 | ❌ failing |
| ops | `ops:cleanup` Evidence removal + purge_synthetic_jolly + purge_synthetic_users | S24 | ✅ covered |
| ops | `ops:audit` Read-only artifact audit: zero rows left | S25 | ✅ covered |

## Cleanup and artifact audit

Purged 1 Jolly(ies), 5 user(s), 1 evidence object(s).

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
| storage.objects (evidence) | 0 |

## Step details

### S01 — Owner signs up at /signup (pass, 0.8 s)

Covers: `route:signup`, `analytics:signup_completed`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | landed on /app | "/app" | "/app" |
| ✓ | empty state copy shown | true | true |
| ✓ | profile username = requested username | "e2e_1cch_owner" | "e2e_1cch_owner" |
| ✓ | auth email recorded | "e2e+20261218-075456-1cch-owner@jollymarket.fyi" | "e2e+20261218-075456-1cch-owner@jollymarket.fyi" |

### S02 — Owner creates [E2E] Jolly from /app (pass, 0.5 s)

Covers: `route:app`, `rpc:create_jolly`, `analytics:jolly_created`, `inv:conservation`, `inv:treasury-mint`, `lmsr:b-default`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | jolly name | "[E2E] 20261218-075456-1cch" | "[E2E] 20261218-075456-1cch" |
| ✓ | jolly creator | "dec4bafc-cf97-4e53-b705-53bdd4670ced" | "dec4bafc-cf97-4e53-b705-53bdd4670ced" |
| ✓ | starting balance | 100 | 100 |
| ✓ | default b = DEFAULT_B (25) | 25 | 25 |
| ✓ | owner membership role | [["dec4bafc-cf97-4e53-b705-53bdd4670ced","owner"]] | [["dec4bafc-cf97-4e53-b705-53bdd4670ced","owner"]] |
| ✓ | owner balance 100 | 100 | 100 |
| ✓ | treasury = −100 × members | -100 | -100 |
| ✓ | Σ balances = 0 | 0 | 0 |
| ✓ | every balance = ledger sum | true | true |
| ✓ | join grant is a balanced ledger pair | true | true |
| ✓ | header balance shows 100.00 | true | true |

### S03 — Owner creates a max-2 invite and an unlimited invite on /members (pass, 0.8 s)

Covers: `route:members`, `rpc:create_invite`, `ui:invite-panel`, `analytics:other`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | two invite URLs shown | [true,true] | [true,true] |
| ✓ | max-2 invite row | [2,null,0] | [2,null,0] |
| ✓ | unlimited invite row (7d expiry) | [null,true,0] | [null,true,0] |
| ✓ | UI shows max-uses counter | true | true |

### S04 — Alice joins via the max-2 invite (sign up → Join) (pass, 1.2 s)

Covers: `route:signup`, `route:invite-valid`, `route:invite-member`, `rpc:invite_preview`, `rpc:accept_invite`, `analytics:invite_viewed`, `analytics:invite_accepted`, `inv:conservation`, `inv:treasury-mint`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | alice: invite landing shows inviter + member count + 100 tokens | [true,true] | [true,true] |
| ✓ | alice: signed-out landing offers signup | true | true |
| ✓ | alice: signed-in invite page shows Join button | true | true |
| ✓ | alice is a member with 100 tokens | [true] | [true] |
| ✓ | treasury −200, Σ = 0 | [-200,0] | [-200,0] |
| ✓ | alice balance = ledger sum | 10000 | 10000 |
| ✓ | max-2 use_count = 1 | 1 | 1 |
| ✓ | alice header balance 100.00 | true | true |
| ✓ | already-member invite page shows Open Jolly | true | true |
| ✓ | already-member revisit did not consume a use | 1 | 1 |

### S05 — Bob joins via the second use of the max-2 invite (pass, 1.0 s)

Covers: `route:invite-valid`, `rpc:accept_invite`, `analytics:invite_accepted`, `inv:conservation`, `inv:treasury-mint`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | bob: invite landing shows inviter + member count + 100 tokens | [true,true] | [true,true] |
| ✓ | bob: signed-out landing offers signup | true | true |
| ✓ | bob: signed-in invite page shows Join button | true | true |
| ✓ | 3 members, each 100 | [100,100,100] | [100,100,100] |
| ✓ | treasury = −300 | -300 | -300 |
| ✓ | Σ balances = 0 | 0 | 0 |
| ✓ | member dec4bafc balance = ledger sum | 10000 | 10000 |
| ✓ | member 57999fe3 balance = ledger sum | 10000 | 10000 |
| ✓ | member 69d56cdb balance = ledger sum | 10000 | 10000 |
| ✓ | max-2 use_count = 2 | 2 | 2 |

### S06 — Carol is refused on the used-up max-2 link (dead end + JM409), then joins via the plain link (pass, 1.2 s)

Covers: `route:invite-invalid`, `rpc:accept_invite-refused`, `rpc:accept_invite`, `route:invite-valid`, `inv:conservation`, `inv:treasury-mint`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | dead-end explains why (limit/expired/revoked) | true | true |
| ✓ | dead-end has no Join button | 0 | 0 |
| ✓ | carol: invite landing shows inviter + member count + 100 tokens | [true,true] | [true,true] |
| ✓ | carol: signed-out landing offers signup | true | true |
| ✓ | carol: signed-in invite page shows Join button | true | true |
| ✓ | direct accept_invite(max-2) refused with JM409 | "JM409" | "JM409" |
| ✓ | carol not a member before joining | false | false |
| ✓ | 4 members each holding 100 | [100,100,100,100] | [100,100,100,100] |
| ✓ | plain invite use_count = 1, max-2 stays 2 | [1,2] | [1,2] |
| ✓ | carol membership records the plain invite | "4e71ed2f-5a04-4b5d-adc4-b9d72129a448" | "4e71ed2f-5a04-4b5d-adc4-b9d72129a448" |
| ✓ | treasury = −400, Σ = 0 | [-400,0] | [-400,0] |

### S07 — Owner revokes the plain link; revoked + unknown links dead-end; signed-out /app redirects to /login (pass, 0.8 s)

Covers: `rpc:revoke_invite`, `ui:invite-panel`, `route:invite-invalid`, `route:invite-not-found`, `proxy:auth-gate`, `analytics:invite_viewed`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | plain invite is listed as active | 1 | 1 |
| ✓ | plain invite revoked_at set | true | true |
| ✓ | revoked link shows dead end | true | true |
| ✓ | signed-out /app redirects to /login?next=/app | ["/login","/app"] | ["/login","/app"] |

### S08 — Outsider signs up (no invite) and cannot open the Jolly URL (pass, 0.5 s)

Covers: `route:signup`, `route:app`, `route:jolly-404`, `analytics:signup_completed`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | outsider /app shows empty state | true | true |
| ✓ | outsider /app lists no Jollies | 0 | 0 |
| ✓ | outsider gets HTTP 404 for the Jolly page | 404 | 404 |
| ✓ | 404 page does not leak the Jolly name | false | false |

### S09 — Owner grants Alice a 7-day market-maker grant; plain member Bob sees the /new gate (pass, 0.7 s)

Covers: `rpc:grant_market_maker`, `ui:mm-panel`, `route:new-gate`, `analytics:other`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | alice appear in market-maker panel | 1 | 1 |
| ✓ | one live grant for alice | 1 | 1 |
| ✓ | grant expires in ~7 days | true | true |
| ✓ | grant granted_by owner | "dec4bafc-cf97-4e53-b705-53bdd4670ced" | "dec4bafc-cf97-4e53-b705-53bdd4670ced" |
| ✓ | bob /new shows gate, no form | 0 | 0 |

### S10 — Granted market maker Alice creates a 3-outcome market on /new (pass, 0.6 s)

Covers: `route:new`, `rpc:create_market-multi`, `lmsr:initial-q`, `lmsr:subsidy-ui`, `analytics:market_created`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | new form shows maxSubsidy for 3 uniform outcomes | true | true |
| ✓ | multi market creator = alice | "57999fe3-9a0d-4e3c-a3dc-0370b64a43cd" | "57999fe3-9a0d-4e3c-a3dc-0370b64a43cd" |
| ✓ | multi market b = 25, version 0, open | [25,0,"open"] | [25,0,"open"] |
| ✓ | outcome labels/positions | [["Red",0],["Green",1],["Blue",2]] | [["Red",0],["Green",1],["Blue",2]] |
| ✓ | initial_q = uniform zeros | [0,0,0] | [0,0,0] |
| ✓ | q = initial_q | [0,0,0] | [0,0,0] |
| ✓ | opening prices uniform 1/3 | [0.3333333333333333,0.3333333333333333,0.3333333333333333] (±1e-12) | [0.3333333333333333,0.3333333333333333,0.3333333333333333] |
| ✓ | market account starts at 0 | 0 | 0 |

### S11 — Owner creates a 30%-opening binary market and a second binary market to cancel (pass, 1.1 s)

Covers: `route:new`, `rpc:create_market-binary`, `lmsr:initial-q`, `lmsr:subsidy-ui`, `analytics:market_created`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | opening chance label shows 30% | true | true |
| ✓ | new form shows maxSubsidy 30.10 | true | true |
| ✓ | new form shows maxSubsidy 17.33 | true | true |
| ✓ | binary: creator owner, b 25, version 0, open, account 0 | ["dec4bafc-cf97-4e53-b705-53bdd4670ced",25,0,"open",0] | ["dec4bafc-cf97-4e53-b705-53bdd4670ced",25,0,"open",0] |
| ✓ | binary: account ledger sum 0 | 0 | 0 |
| ✓ | cancel: creator owner, b 25, version 0, open, account 0 | ["dec4bafc-cf97-4e53-b705-53bdd4670ced",25,0,"open",0] | ["dec4bafc-cf97-4e53-b705-53bdd4670ced",25,0,"open",0] |
| ✓ | cancel: account ledger sum 0 | 0 | 0 |
| ✓ | 30% binary initial_q matches lmsr.initialQ | [-21.18244650968009,0] (±1e-12) | [-21.1824465096801,0] |
| ✓ | 30% binary q = initial_q | [-21.18244650968009,0] (±1e-12) | [-21.1824465096801,0] |
| ✓ | 30% binary opening Yes price = 0.30 | 0.3 (±1e-12) | 0.29999999999999993 |
| ✓ | 50% binary initial_q zeros | [0,0] | [0,0] |

### S12 — Initial q, prices and accounts verified for all three markets (pass, 0.1 s)

Covers: `lmsr:initial-q`, `lmsr:b-default`, `inv:market-account`, `inv:version`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | binary: b = 25 | 25 | 25 |
| ✓ | binary: version 0, status open | [0,"open"] | [0,"open"] |
| ✓ | binary: prices(q,b) sum to 1 | 1 (±1e-12) | 1 |
| ✓ | binary: market account 0 | 0 | 0 |
| ✓ | multi: b = 25 | 25 | 25 |
| ✓ | multi: version 0, status open | [0,"open"] | [0,"open"] |
| ✓ | multi: prices(q,b) sum to 1 | 1 (±1e-12) | 1 |
| ✓ | multi: market account 0 | 0 | 0 |
| ✓ | cancel: b = 25 | 25 | 25 |
| ✓ | cancel: version 0, status open | [0,"open"] | [0,"open"] |
| ✓ | cancel: prices(q,b) sum to 1 | 1 (±1e-12) | 1 |
| ✓ | cancel: market account 0 | 0 | 0 |

### S13 — Binary market: 7 trades (buys, sells, quick buttons), each verified against lmsr quotes and DB rows (pass, 10.0 s)

Covers: `route:board`, `rpc:apply_trade`, `edge:trade-200-buy`, `edge:trade-200-sell`, `lmsr:quote-buy`, `lmsr:quote-sell`, `ui:trade-panel`, `ui:trade-quick`, `ui:prices`, `ui:whos-holding`, `analytics:trade_completed`, `inv:trade-ledger`, `inv:q-delta`, `inv:version`, `inv:positions`, `inv:balance-eq-ledger`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | t1(alice buy binary): UI quote shares = lmsr.quoteBuy shares | "24.26" | "24.26" |
| ✓ | t1(alice buy binary): UI avg price = lmsr quote | "0.41" | "0.41" |
| ✓ | t1(alice buy binary): UI success text | "Bought 24.26 Yes for 10.00." | "Bought 24.26 Yes for 10.00." |
| ✓ | t1(alice buy binary): exactly one new trade row | true | true |
| ✓ | t1(alice buy binary): trade side/user/outcome | ["buy","57999fe3-9a0d-4e3c-a3dc-0370b64a43cd","bffd1f31-ac9a-4df2-991a-4d7695e127b8","d130aa6e-3083-4eea-b023-f842845aedf0"] | ["buy","57999fe3-9a0d-4e3c-a3dc-0370b64a43cd","bffd1f31-ac9a-4df2-991a-4d7695e127b8","d130aa6e-3083-4eea-b023-f842845aedf0"] |
| ✓ | t1(alice buy binary): trade cost = buy 10 (exact cents) | 1000 | 1000 |
| ✓ | t1(alice buy binary): trade shares within 1e-9 of quote | 24.263938782414453 (±1e-9) | 24.2639387824145 |
| ✓ | t1(alice buy binary): trade price = tokens/shares | 0.41213424125713694 (±1e-9) | 0.412134241257137 |
| ✓ | t1(alice buy binary): version +1 | 1 | 1 |
| ✓ | t1(alice buy binary): q[Yes] moves by ±shares | 3.0814922727343514 (±1e-9) | 3.08149227273436 |
| ✓ | t1(alice buy binary): q[No] unchanged | 0 (±1e-9) | 0 |
| ✓ | t1(alice buy binary): traded q delta = shares | 24.263938782414453 (±1e-9) | 24.26393878241446 |
| ✓ | t1(alice buy binary): user balance delta = -10 | -1000 | -1000 |
| ✓ | t1(alice buy binary): market account delta = 10 | 1000 | 1000 |
| ✓ | t1(alice buy binary): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t1(alice buy binary): user ledger row = −signed tokens | -1000 | -1000 |
| ✓ | t1(alice buy binary): market ledger row = signed tokens | 1000 | 1000 |
| ✓ | t1(alice buy binary): ledger rows are one txn | true | true |
| ✓ | t1(alice buy binary): position shares updated | 24.263938782414453 (±1e-9) | 24.2639387824145 |
| ✓ | t1(alice buy binary): position avg_cost updated | 0.41213424125713694 (±1e-9) | 0.412134241257137 |
| ✓ | t1(alice buy binary): Σ balances still 0 | 0 | 0 |
| ✓ | t1(alice buy binary): every balance = ledger sum | true | true |
| ✓ | t1(alice buy binary): displayed prices = prices(q_after, b) | ["0.53","0.47"] | ["0.53","0.47"] |
| ✓ | t1(alice buy binary): header balance shows 90.00 | true | true |
| ✓ | t2(bob buy binary): UI quote shares = lmsr.quoteBuy shares | "14.75" | "14.75" |
| ✓ | t2(bob buy binary): UI avg price = lmsr quote | "0.54" | "0.54" |
| ✓ | t2(bob buy binary): UI success text | "Bought 14.75 No for 8.00." | "Bought 14.75 No for 8.00." |
| ✓ | t2(bob buy binary): exactly one new trade row | true | true |
| ✓ | t2(bob buy binary): trade side/user/outcome | ["buy","69d56cdb-fcc4-478b-afca-383325f56fe9","e4c9dedf-68ff-4603-835d-a7d66fd4728d","d130aa6e-3083-4eea-b023-f842845aedf0"] | ["buy","69d56cdb-fcc4-478b-afca-383325f56fe9","e4c9dedf-68ff-4603-835d-a7d66fd4728d","d130aa6e-3083-4eea-b023-f842845aedf0"] |
| ✓ | t2(bob buy binary): trade cost = buy 8 (exact cents) | 800 | 800 |
| ✓ | t2(bob buy binary): trade shares within 1e-9 of quote | 14.746369332642653 (±1e-9) | 14.7463693326427 |
| ✓ | t2(bob buy binary): trade price = tokens/shares | 0.5425064176502857 (±1e-9) | 0.542506417650286 |
| ✓ | t2(bob buy binary): version +1 | 2 | 2 |
| ✓ | t2(bob buy binary): q[Yes] unchanged | 3.08149227273436 (±1e-9) | 3.08149227273436 |
| ✓ | t2(bob buy binary): q[No] moves by ±shares | 14.746369332642653 (±1e-9) | 14.7463693326427 |
| ✓ | t2(bob buy binary): traded q delta = shares | 14.746369332642653 (±1e-9) | 14.7463693326427 |
| ✓ | t2(bob buy binary): user balance delta = -8 | -800 | -800 |
| ✓ | t2(bob buy binary): market account delta = 8 | 800 | 800 |
| ✓ | t2(bob buy binary): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t2(bob buy binary): user ledger row = −signed tokens | -800 | -800 |
| ✓ | t2(bob buy binary): market ledger row = signed tokens | 800 | 800 |
| ✓ | t2(bob buy binary): ledger rows are one txn | true | true |
| ✓ | t2(bob buy binary): position shares updated | 14.746369332642653 (±1e-9) | 14.7463693326427 |
| ✓ | t2(bob buy binary): position avg_cost updated | 0.5425064176502857 (±1e-9) | 0.542506417650286 |
| ✓ | t2(bob buy binary): Σ balances still 0 | 0 | 0 |
| ✓ | t2(bob buy binary): every balance = ledger sum | true | true |
| ✓ | t2(bob buy binary): displayed prices = prices(q_after, b) | ["0.39","0.61"] | ["0.39","0.61"] |
| ✓ | t2(bob buy binary): header balance shows 92.00 | true | true |
| ✓ | t3(owner buy binary): quick buttons fill amount 6 | "6" | "6" |
| ✓ | t3(owner buy binary): UI quote shares = lmsr.quoteBuy shares | "13.32" | "13.32" |
| ✓ | t3(owner buy binary): UI avg price = lmsr quote | "0.45" | "0.45" |
| ✓ | t3(owner buy binary): UI success text | "Bought 13.32 Yes for 6.00." | "Bought 13.32 Yes for 6.00." |
| ✓ | t3(owner buy binary): exactly one new trade row | true | true |
| ✓ | t3(owner buy binary): trade side/user/outcome | ["buy","dec4bafc-cf97-4e53-b705-53bdd4670ced","bffd1f31-ac9a-4df2-991a-4d7695e127b8","d130aa6e-3083-4eea-b023-f842845aedf0"] | ["buy","dec4bafc-cf97-4e53-b705-53bdd4670ced","bffd1f31-ac9a-4df2-991a-4d7695e127b8","d130aa6e-3083-4eea-b023-f842845aedf0"] |
| ✓ | t3(owner buy binary): trade cost = buy 6 (exact cents) | 600 | 600 |
| ✓ | t3(owner buy binary): trade shares within 1e-9 of quote | 13.32110080739245 (±1e-9) | 13.3211008073924 |
| ✓ | t3(owner buy binary): trade price = tokens/shares | 0.4504132268611272 (±1e-9) | 0.450413226861127 |
| ✓ | t3(owner buy binary): version +1 | 3 | 3 |
| ✓ | t3(owner buy binary): q[Yes] moves by ±shares | 16.40259308012681 (±1e-9) | 16.4025930801268 |
| ✓ | t3(owner buy binary): q[No] unchanged | 14.7463693326427 (±1e-9) | 14.7463693326427 |
| ✓ | t3(owner buy binary): traded q delta = shares | 13.32110080739245 (±1e-9) | 13.321100807392439 |
| ✓ | t3(owner buy binary): user balance delta = -6 | -600 | -600 |
| ✓ | t3(owner buy binary): market account delta = 6 | 600 | 600 |
| ✓ | t3(owner buy binary): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t3(owner buy binary): user ledger row = −signed tokens | -600 | -600 |
| ✓ | t3(owner buy binary): market ledger row = signed tokens | 600 | 600 |
| ✓ | t3(owner buy binary): ledger rows are one txn | true | true |
| ✓ | t3(owner buy binary): position shares updated | 13.32110080739245 (±1e-9) | 13.3211008073924 |
| ✓ | t3(owner buy binary): position avg_cost updated | 0.4504132268611272 (±1e-9) | 0.450413226861127 |
| ✓ | t3(owner buy binary): Σ balances still 0 | 0 | 0 |
| ✓ | t3(owner buy binary): every balance = ledger sum | true | true |
| ✓ | t3(owner buy binary): displayed prices = prices(q_after, b) | ["0.52","0.48"] | ["0.52","0.48"] |
| ✓ | t3(owner buy binary): header balance shows 94.00 | true | true |
| ✓ | t4(carol buy binary): UI quote shares = lmsr.quoteBuy shares | "20.54" | "20.54" |
| ✓ | t4(carol buy binary): UI avg price = lmsr quote | "0.58" | "0.58" |
| ✓ | t4(carol buy binary): UI success text | "Bought 20.54 No for 12.00." | "Bought 20.54 No for 12.00." |
| ✓ | t4(carol buy binary): exactly one new trade row | true | true |
| ✓ | t4(carol buy binary): trade side/user/outcome | ["buy","4239d919-844d-4e80-b446-2bc950ef222a","e4c9dedf-68ff-4603-835d-a7d66fd4728d","d130aa6e-3083-4eea-b023-f842845aedf0"] | ["buy","4239d919-844d-4e80-b446-2bc950ef222a","e4c9dedf-68ff-4603-835d-a7d66fd4728d","d130aa6e-3083-4eea-b023-f842845aedf0"] |
| ✓ | t4(carol buy binary): trade cost = buy 12 (exact cents) | 1200 | 1200 |
| ✓ | t4(carol buy binary): trade shares within 1e-9 of quote | 20.542306807678663 (±1e-9) | 20.5423068076787 |
| ✓ | t4(carol buy binary): trade price = tokens/shares | 0.5841602947685715 (±1e-9) | 0.584160294768571 |
| ✓ | t4(carol buy binary): version +1 | 4 | 4 |
| ✓ | t4(carol buy binary): q[Yes] unchanged | 16.4025930801268 (±1e-9) | 16.4025930801268 |
| ✓ | t4(carol buy binary): q[No] moves by ±shares | 35.288676140321364 (±1e-9) | 35.2886761403213 |
| ✓ | t4(carol buy binary): traded q delta = shares | 20.542306807678663 (±1e-9) | 20.5423068076786 |
| ✓ | t4(carol buy binary): user balance delta = -12 | -1200 | -1200 |
| ✓ | t4(carol buy binary): market account delta = 12 | 1200 | 1200 |
| ✓ | t4(carol buy binary): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t4(carol buy binary): user ledger row = −signed tokens | -1200 | -1200 |
| ✓ | t4(carol buy binary): market ledger row = signed tokens | 1200 | 1200 |
| ✓ | t4(carol buy binary): ledger rows are one txn | true | true |
| ✓ | t4(carol buy binary): position shares updated | 20.542306807678663 (±1e-9) | 20.5423068076787 |
| ✓ | t4(carol buy binary): position avg_cost updated | 0.5841602947685715 (±1e-9) | 0.584160294768571 |
| ✓ | t4(carol buy binary): Σ balances still 0 | 0 | 0 |
| ✓ | t4(carol buy binary): every balance = ledger sum | true | true |
| ✓ | t4(carol buy binary): displayed prices = prices(q_after, b) | ["0.32","0.68"] | ["0.32","0.68"] |
| ✓ | t4(carol buy binary): header balance shows 88.00 | true | true |
| ✓ | t5(alice sell binary): UI quote proceeds = lmsr.quoteSell tokens | "1.21 tokens" | "1.21 tokens" |
| ✓ | t5(alice sell binary): UI avg price = lmsr quote | "0.30" | "0.30" |
| ✓ | t5(alice sell binary): UI success text | "Sold 4 Yes for 1.21." | "Sold 4 Yes for 1.21." |
| ✓ | t5(alice sell binary): exactly one new trade row | true | true |
| ✓ | t5(alice sell binary): trade side/user/outcome | ["sell","57999fe3-9a0d-4e3c-a3dc-0370b64a43cd","bffd1f31-ac9a-4df2-991a-4d7695e127b8","d130aa6e-3083-4eea-b023-f842845aedf0"] | ["sell","57999fe3-9a0d-4e3c-a3dc-0370b64a43cd","bffd1f31-ac9a-4df2-991a-4d7695e127b8","d130aa6e-3083-4eea-b023-f842845aedf0"] |
| ✓ | t5(alice sell binary): trade cost = sell 1.21 (exact cents) | -121 | -121 |
| ✓ | t5(alice sell binary): trade shares within 1e-9 of quote | 4 (±1e-9) | 4 |
| ✓ | t5(alice sell binary): trade price = tokens/shares | 0.3025 (±1e-9) | 0.3025 |
| ✓ | t5(alice sell binary): version +1 | 5 | 5 |
| ✓ | t5(alice sell binary): q[Yes] moves by ±shares | 12.402593080126799 (±1e-9) | 12.4025930801268 |
| ✓ | t5(alice sell binary): q[No] unchanged | 35.2886761403213 (±1e-9) | 35.2886761403213 |
| ✓ | t5(alice sell binary): traded q delta = shares | -4 (±1e-9) | -3.9999999999999982 |
| ✓ | t5(alice sell binary): user balance delta = 1.21 | 121 | 121 |
| ✓ | t5(alice sell binary): market account delta = -1.21 | -121 | -121 |
| ✓ | t5(alice sell binary): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t5(alice sell binary): user ledger row = −signed tokens | 121 | 121 |
| ✓ | t5(alice sell binary): market ledger row = signed tokens | -121 | -121 |
| ✓ | t5(alice sell binary): ledger rows are one txn | true | true |
| ✓ | t5(alice sell binary): position shares updated | 20.2639387824145 (±1e-9) | 20.2639387824145 |
| ✓ | t5(alice sell binary): position avg_cost updated | 0.412134241257137 (±1e-9) | 0.412134241257137 |
| ✓ | t5(alice sell binary): Σ balances still 0 | 0 | 0 |
| ✓ | t5(alice sell binary): every balance = ledger sum | true | true |
| ✓ | t5(alice sell binary): displayed prices = prices(q_after, b) | ["0.29","0.71"] | ["0.29","0.71"] |
| ✓ | t5(alice sell binary): header balance shows 91.21 | true | true |
| ✓ | t6(bob sell binary): UI quote proceeds = lmsr.quoteSell tokens | "2.10 tokens" | "2.10 tokens" |
| ✓ | t6(bob sell binary): UI avg price = lmsr quote | "0.70" | "0.70" |
| ✓ | t6(bob sell binary): UI success text | "Sold 3 No for 2.10." | "Sold 3 No for 2.10." |
| ✓ | t6(bob sell binary): exactly one new trade row | true | true |
| ✓ | t6(bob sell binary): trade side/user/outcome | ["sell","69d56cdb-fcc4-478b-afca-383325f56fe9","e4c9dedf-68ff-4603-835d-a7d66fd4728d","d130aa6e-3083-4eea-b023-f842845aedf0"] | ["sell","69d56cdb-fcc4-478b-afca-383325f56fe9","e4c9dedf-68ff-4603-835d-a7d66fd4728d","d130aa6e-3083-4eea-b023-f842845aedf0"] |
| ✓ | t6(bob sell binary): trade cost = sell 2.1 (exact cents) | -210 | -210 |
| ✓ | t6(bob sell binary): trade shares within 1e-9 of quote | 3 (±1e-9) | 3 |
| ✓ | t6(bob sell binary): trade price = tokens/shares | 0.7000000000000001 (±1e-9) | 0.7 |
| ✓ | t6(bob sell binary): version +1 | 6 | 6 |
| ✓ | t6(bob sell binary): q[Yes] unchanged | 12.4025930801268 (±1e-9) | 12.4025930801268 |
| ✓ | t6(bob sell binary): q[No] moves by ±shares | 32.2886761403213 (±1e-9) | 32.2886761403213 |
| ✓ | t6(bob sell binary): traded q delta = shares | -3 (±1e-9) | -3 |
| ✓ | t6(bob sell binary): user balance delta = 2.1 | 210 | 210 |
| ✓ | t6(bob sell binary): market account delta = -2.1 | -210 | -210 |
| ✓ | t6(bob sell binary): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t6(bob sell binary): user ledger row = −signed tokens | 210 | 210 |
| ✓ | t6(bob sell binary): market ledger row = signed tokens | -210 | -210 |
| ✓ | t6(bob sell binary): ledger rows are one txn | true | true |
| ✓ | t6(bob sell binary): position shares updated | 11.7463693326427 (±1e-9) | 11.7463693326427 |
| ✓ | t6(bob sell binary): position avg_cost updated | 0.542506417650286 (±1e-9) | 0.542506417650286 |
| ✓ | t6(bob sell binary): Σ balances still 0 | 0 | 0 |
| ✓ | t6(bob sell binary): every balance = ledger sum | true | true |
| ✓ | t6(bob sell binary): displayed prices = prices(q_after, b) | ["0.31","0.69"] | ["0.31","0.69"] |
| ✓ | t6(bob sell binary): header balance shows 94.10 | true | true |
| ✓ | t7(carol sell binary): Max fills the exact holding | "20.5423068076787" | "20.5423068076787" |
| ✓ | t7(carol sell binary): UI quote proceeds = lmsr.quoteSell tokens | "12.19 tokens" | "12.19 tokens" |
| ✓ | t7(carol sell binary): UI avg price = lmsr quote | "0.59" | "0.59" |
| ✓ | t7(carol sell binary): UI success text | "Sold 20.54 No for 12.19." | "Sold 20.54 No for 12.19." |
| ✓ | t7(carol sell binary): exactly one new trade row | true | true |
| ✓ | t7(carol sell binary): trade side/user/outcome | ["sell","4239d919-844d-4e80-b446-2bc950ef222a","e4c9dedf-68ff-4603-835d-a7d66fd4728d","d130aa6e-3083-4eea-b023-f842845aedf0"] | ["sell","4239d919-844d-4e80-b446-2bc950ef222a","e4c9dedf-68ff-4603-835d-a7d66fd4728d","d130aa6e-3083-4eea-b023-f842845aedf0"] |
| ✓ | t7(carol sell binary): trade cost = sell 12.19 (exact cents) | -1219 | -1219 |
| ✓ | t7(carol sell binary): trade shares within 1e-9 of quote | 20.5423068076787 (±1e-9) | 20.5423068076787 |
| ✓ | t7(carol sell binary): trade price = tokens/shares | 0.5934094994357394 (±1e-9) | 0.593409499435739 |
| ✓ | t7(carol sell binary): version +1 | 7 | 7 |
| ✓ | t7(carol sell binary): q[Yes] unchanged | 12.4025930801268 (±1e-9) | 12.4025930801268 |
| ✓ | t7(carol sell binary): q[No] moves by ±shares | 11.746369332642601 (±1e-9) | 11.7463693326426 |
| ✓ | t7(carol sell binary): traded q delta = shares | -20.5423068076787 (±1e-9) | -20.5423068076787 |
| ✓ | t7(carol sell binary): user balance delta = 12.19 | 1219 | 1219 |
| ✓ | t7(carol sell binary): market account delta = -12.19 | -1219 | -1219 |
| ✓ | t7(carol sell binary): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t7(carol sell binary): user ledger row = −signed tokens | 1219 | 1219 |
| ✓ | t7(carol sell binary): market ledger row = signed tokens | -1219 | -1219 |
| ✓ | t7(carol sell binary): ledger rows are one txn | true | true |
| ✓ | t7(carol sell binary): position shares updated | 0 (±1e-9) | 0 |
| ✓ | t7(carol sell binary): position avg_cost updated | 0 (±1e-9) | 0 |
| ✓ | t7(carol sell binary): Σ balances still 0 | 0 | 0 |
| ✓ | t7(carol sell binary): every balance = ledger sum | true | true |
| ✓ | t7(carol sell binary): displayed prices = prices(q_after, b) | ["0.51","0.49"] | ["0.51","0.49"] |
| ✓ | t7(carol sell binary): header balance shows 100.19 | true | true |
| ✓ | holding card Yes: e2e_1cch_alice 20.26 sh | true | true |
| ✓ | holding card Yes: e2e_1cch_owner 13.32 sh | true | true |
| ✓ | holding card No: e2e_1cch_bob 11.75 sh | true | true |

### S14 — Multiple-choice market: 5 trades verified against lmsr quotes (pass, 5.7 s)

Covers: `rpc:apply_trade`, `edge:trade-200-buy`, `edge:trade-200-sell`, `lmsr:quote-buy`, `lmsr:quote-sell`, `ui:trade-panel`, `ui:prices`, `analytics:trade_completed`, `inv:trade-ledger`, `inv:q-delta`, `inv:version`, `inv:positions`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | t8(alice buy multi): UI quote shares = lmsr.quoteBuy shares | "22.66" | "22.66" |
| ✓ | t8(alice buy multi): UI avg price = lmsr quote | "0.44" | "0.44" |
| ✓ | t8(alice buy multi): UI success text | "Bought 22.66 Red for 10.00." | "Bought 22.66 Red for 10.00." |
| ✓ | t8(alice buy multi): exactly one new trade row | true | true |
| ✓ | t8(alice buy multi): trade side/user/outcome | ["buy","57999fe3-9a0d-4e3c-a3dc-0370b64a43cd","df52ce5a-41c3-41f9-bae2-f352022cc666","09487e28-cdda-452c-a9f9-a78d4b6fac1d"] | ["buy","57999fe3-9a0d-4e3c-a3dc-0370b64a43cd","df52ce5a-41c3-41f9-bae2-f352022cc666","09487e28-cdda-452c-a9f9-a78d4b6fac1d"] |
| ✓ | t8(alice buy multi): trade cost = buy 10 (exact cents) | 1000 | 1000 |
| ✓ | t8(alice buy multi): trade shares within 1e-9 of quote | 22.660798259331692 (±1e-9) | 22.6607982593317 |
| ✓ | t8(alice buy multi): trade price = tokens/shares | 0.44129072089867843 (±1e-9) | 0.441290720898678 |
| ✓ | t8(alice buy multi): version +1 | 1 | 1 |
| ✓ | t8(alice buy multi): q[Red] moves by ±shares | 22.660798259331692 (±1e-9) | 22.6607982593317 |
| ✓ | t8(alice buy multi): q[Green] unchanged | 0 (±1e-9) | 0 |
| ✓ | t8(alice buy multi): q[Blue] unchanged | 0 (±1e-9) | 0 |
| ✓ | t8(alice buy multi): traded q delta = shares | 22.660798259331692 (±1e-9) | 22.6607982593317 |
| ✓ | t8(alice buy multi): user balance delta = -10 | -1000 | -1000 |
| ✓ | t8(alice buy multi): market account delta = 10 | 1000 | 1000 |
| ✓ | t8(alice buy multi): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t8(alice buy multi): user ledger row = −signed tokens | -1000 | -1000 |
| ✓ | t8(alice buy multi): market ledger row = signed tokens | 1000 | 1000 |
| ✓ | t8(alice buy multi): ledger rows are one txn | true | true |
| ✓ | t8(alice buy multi): position shares updated | 22.660798259331692 (±1e-9) | 22.6607982593317 |
| ✓ | t8(alice buy multi): position avg_cost updated | 0.44129072089867843 (±1e-9) | 0.441290720898678 |
| ✓ | t8(alice buy multi): Σ balances still 0 | 0 | 0 |
| ✓ | t8(alice buy multi): every balance = ledger sum | true | true |
| ✓ | t8(alice buy multi): displayed prices = prices(q_after, b) | ["0.55","0.22","0.22"] | ["0.55","0.22","0.22"] |
| ✓ | t8(alice buy multi): header balance shows 81.21 | true | true |
| ✓ | t9(bob buy multi): UI quote shares = lmsr.quoteBuy shares | "17.21" | "17.21" |
| ✓ | t9(bob buy multi): UI avg price = lmsr quote | "0.29" | "0.29" |
| ✓ | t9(bob buy multi): UI success text | "Bought 17.21 Green for 5.00." | "Bought 17.21 Green for 5.00." |
| ✓ | t9(bob buy multi): exactly one new trade row | true | true |
| ✓ | t9(bob buy multi): trade side/user/outcome | ["buy","69d56cdb-fcc4-478b-afca-383325f56fe9","fa8cb3d4-7f04-4c73-86ca-df9004c77699","09487e28-cdda-452c-a9f9-a78d4b6fac1d"] | ["buy","69d56cdb-fcc4-478b-afca-383325f56fe9","fa8cb3d4-7f04-4c73-86ca-df9004c77699","09487e28-cdda-452c-a9f9-a78d4b6fac1d"] |
| ✓ | t9(bob buy multi): trade cost = buy 5 (exact cents) | 500 | 500 |
| ✓ | t9(bob buy multi): trade shares within 1e-9 of quote | 17.214447786382074 (±1e-9) | 17.2144477863821 |
| ✓ | t9(bob buy multi): trade price = tokens/shares | 0.29045369692052375 (±1e-9) | 0.290453696920524 |
| ✓ | t9(bob buy multi): version +1 | 2 | 2 |
| ✓ | t9(bob buy multi): q[Red] unchanged | 22.6607982593317 (±1e-9) | 22.6607982593317 |
| ✓ | t9(bob buy multi): q[Green] moves by ±shares | 17.214447786382074 (±1e-9) | 17.2144477863821 |
| ✓ | t9(bob buy multi): q[Blue] unchanged | 0 (±1e-9) | 0 |
| ✓ | t9(bob buy multi): traded q delta = shares | 17.214447786382074 (±1e-9) | 17.2144477863821 |
| ✓ | t9(bob buy multi): user balance delta = -5 | -500 | -500 |
| ✓ | t9(bob buy multi): market account delta = 5 | 500 | 500 |
| ✓ | t9(bob buy multi): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t9(bob buy multi): user ledger row = −signed tokens | -500 | -500 |
| ✓ | t9(bob buy multi): market ledger row = signed tokens | 500 | 500 |
| ✓ | t9(bob buy multi): ledger rows are one txn | true | true |
| ✓ | t9(bob buy multi): position shares updated | 17.214447786382074 (±1e-9) | 17.2144477863821 |
| ✓ | t9(bob buy multi): position avg_cost updated | 0.29045369692052375 (±1e-9) | 0.290453696920524 |
| ✓ | t9(bob buy multi): Σ balances still 0 | 0 | 0 |
| ✓ | t9(bob buy multi): every balance = ledger sum | true | true |
| ✓ | t9(bob buy multi): displayed prices = prices(q_after, b) | ["0.45","0.36","0.18"] | ["0.45","0.36","0.18"] |
| ✓ | t9(bob buy multi): header balance shows 89.10 | true | true |
| ✓ | t10(owner buy multi): UI quote shares = lmsr.quoteBuy shares | "8.11" | "8.11" |
| ✓ | t10(owner buy multi): UI avg price = lmsr quote | "0.49" | "0.49" |
| ✓ | t10(owner buy multi): UI success text | "Bought 8.11 Red for 4.00." | "Bought 8.11 Red for 4.00." |
| ✓ | t10(owner buy multi): exactly one new trade row | true | true |
| ✓ | t10(owner buy multi): trade side/user/outcome | ["buy","dec4bafc-cf97-4e53-b705-53bdd4670ced","df52ce5a-41c3-41f9-bae2-f352022cc666","09487e28-cdda-452c-a9f9-a78d4b6fac1d"] | ["buy","dec4bafc-cf97-4e53-b705-53bdd4670ced","df52ce5a-41c3-41f9-bae2-f352022cc666","09487e28-cdda-452c-a9f9-a78d4b6fac1d"] |
| ✓ | t10(owner buy multi): trade cost = buy 4 (exact cents) | 400 | 400 |
| ✓ | t10(owner buy multi): trade shares within 1e-9 of quote | 8.109046498053413 (±1e-9) | 8.10904649805341 |
| ✓ | t10(owner buy multi): trade price = tokens/shares | 0.49327624412564475 (±1e-9) | 0.493276244125645 |
| ✓ | t10(owner buy multi): version +1 | 3 | 3 |
| ✓ | t10(owner buy multi): q[Red] moves by ±shares | 30.769844757385112 (±1e-9) | 30.7698447573851 |
| ✓ | t10(owner buy multi): q[Green] unchanged | 17.2144477863821 (±1e-9) | 17.2144477863821 |
| ✓ | t10(owner buy multi): q[Blue] unchanged | 0 (±1e-9) | 0 |
| ✓ | t10(owner buy multi): traded q delta = shares | 8.109046498053413 (±1e-9) | 8.109046498053402 |
| ✓ | t10(owner buy multi): user balance delta = -4 | -400 | -400 |
| ✓ | t10(owner buy multi): market account delta = 4 | 400 | 400 |
| ✓ | t10(owner buy multi): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t10(owner buy multi): user ledger row = −signed tokens | -400 | -400 |
| ✓ | t10(owner buy multi): market ledger row = signed tokens | 400 | 400 |
| ✓ | t10(owner buy multi): ledger rows are one txn | true | true |
| ✓ | t10(owner buy multi): position shares updated | 8.109046498053413 (±1e-9) | 8.10904649805341 |
| ✓ | t10(owner buy multi): position avg_cost updated | 0.49327624412564475 (±1e-9) | 0.493276244125645 |
| ✓ | t10(owner buy multi): Σ balances still 0 | 0 | 0 |
| ✓ | t10(owner buy multi): every balance = ledger sum | true | true |
| ✓ | t10(owner buy multi): displayed prices = prices(q_after, b) | ["0.53","0.31","0.16"] | ["0.53","0.31","0.16"] |
| ✓ | t10(owner buy multi): header balance shows 90.00 | true | true |
| ✓ | t11(bob buy multi): UI quote shares = lmsr.quoteBuy shares | "28.06" | "28.06" |
| ✓ | t11(bob buy multi): UI avg price = lmsr quote | "0.25" | "0.25" |
| ✓ | t11(bob buy multi): UI success text | "Bought 28.06 Blue for 7.00." | "Bought 28.06 Blue for 7.00." |
| ✓ | t11(bob buy multi): exactly one new trade row | true | true |
| ✓ | t11(bob buy multi): trade side/user/outcome | ["buy","69d56cdb-fcc4-478b-afca-383325f56fe9","9c5a61c9-25ba-403b-9b50-a830c0cd9321","09487e28-cdda-452c-a9f9-a78d4b6fac1d"] | ["buy","69d56cdb-fcc4-478b-afca-383325f56fe9","9c5a61c9-25ba-403b-9b50-a830c0cd9321","09487e28-cdda-452c-a9f9-a78d4b6fac1d"] |
| ✓ | t11(bob buy multi): trade cost = buy 7 (exact cents) | 700 | 700 |
| ✓ | t11(bob buy multi): trade shares within 1e-9 of quote | 28.064912044791356 (±1e-9) | 28.0649120447914 |
| ✓ | t11(bob buy multi): trade price = tokens/shares | 0.24942176867784444 (±1e-9) | 0.249421768677844 |
| ✓ | t11(bob buy multi): version +1 | 4 | 4 |
| ✓ | t11(bob buy multi): q[Red] unchanged | 30.7698447573851 (±1e-9) | 30.7698447573851 |
| ✓ | t11(bob buy multi): q[Green] unchanged | 17.2144477863821 (±1e-9) | 17.2144477863821 |
| ✓ | t11(bob buy multi): q[Blue] moves by ±shares | 28.064912044791356 (±1e-9) | 28.0649120447914 |
| ✓ | t11(bob buy multi): traded q delta = shares | 28.064912044791356 (±1e-9) | 28.0649120447914 |
| ✓ | t11(bob buy multi): user balance delta = -7 | -700 | -700 |
| ✓ | t11(bob buy multi): market account delta = 7 | 700 | 700 |
| ✓ | t11(bob buy multi): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t11(bob buy multi): user ledger row = −signed tokens | -700 | -700 |
| ✓ | t11(bob buy multi): market ledger row = signed tokens | 700 | 700 |
| ✓ | t11(bob buy multi): ledger rows are one txn | true | true |
| ✓ | t11(bob buy multi): position shares updated | 28.064912044791356 (±1e-9) | 28.0649120447914 |
| ✓ | t11(bob buy multi): position avg_cost updated | 0.24942176867784444 (±1e-9) | 0.249421768677844 |
| ✓ | t11(bob buy multi): Σ balances still 0 | 0 | 0 |
| ✓ | t11(bob buy multi): every balance = ledger sum | true | true |
| ✓ | t11(bob buy multi): displayed prices = prices(q_after, b) | ["0.40","0.23","0.36"] | ["0.40","0.23","0.36"] |
| ✓ | t11(bob buy multi): header balance shows 82.10 | true | true |
| ✓ | t12(alice sell multi): UI quote proceeds = lmsr.quoteSell tokens | "1.16 tokens" | "1.16 tokens" |
| ✓ | t12(alice sell multi): UI avg price = lmsr quote | "0.39" | "0.39" |
| ✓ | t12(alice sell multi): UI success text | "Sold 3 Red for 1.16." | "Sold 3 Red for 1.16." |
| ✓ | t12(alice sell multi): exactly one new trade row | true | true |
| ✓ | t12(alice sell multi): trade side/user/outcome | ["sell","57999fe3-9a0d-4e3c-a3dc-0370b64a43cd","df52ce5a-41c3-41f9-bae2-f352022cc666","09487e28-cdda-452c-a9f9-a78d4b6fac1d"] | ["sell","57999fe3-9a0d-4e3c-a3dc-0370b64a43cd","df52ce5a-41c3-41f9-bae2-f352022cc666","09487e28-cdda-452c-a9f9-a78d4b6fac1d"] |
| ✓ | t12(alice sell multi): trade cost = sell 1.16 (exact cents) | -116 | -116 |
| ✓ | t12(alice sell multi): trade shares within 1e-9 of quote | 3 (±1e-9) | 3 |
| ✓ | t12(alice sell multi): trade price = tokens/shares | 0.38666666666666666 (±1e-9) | 0.386666666666667 |
| ✓ | t12(alice sell multi): version +1 | 5 | 5 |
| ✓ | t12(alice sell multi): q[Red] moves by ±shares | 27.7698447573851 (±1e-9) | 27.7698447573851 |
| ✓ | t12(alice sell multi): q[Green] unchanged | 17.2144477863821 (±1e-9) | 17.2144477863821 |
| ✓ | t12(alice sell multi): q[Blue] unchanged | 28.0649120447914 (±1e-9) | 28.0649120447914 |
| ✓ | t12(alice sell multi): traded q delta = shares | -3 (±1e-9) | -3 |
| ✓ | t12(alice sell multi): user balance delta = 1.16 | 116 | 116 |
| ✓ | t12(alice sell multi): market account delta = -1.16 | -116 | -116 |
| ✓ | t12(alice sell multi): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t12(alice sell multi): user ledger row = −signed tokens | 116 | 116 |
| ✓ | t12(alice sell multi): market ledger row = signed tokens | -116 | -116 |
| ✓ | t12(alice sell multi): ledger rows are one txn | true | true |
| ✓ | t12(alice sell multi): position shares updated | 19.6607982593317 (±1e-9) | 19.6607982593317 |
| ✓ | t12(alice sell multi): position avg_cost updated | 0.441290720898678 (±1e-9) | 0.441290720898678 |
| ✓ | t12(alice sell multi): Σ balances still 0 | 0 | 0 |
| ✓ | t12(alice sell multi): every balance = ledger sum | true | true |
| ✓ | t12(alice sell multi): displayed prices = prices(q_after, b) | ["0.37","0.25","0.38"] | ["0.37","0.25","0.38"] |
| ✓ | t12(alice sell multi): header balance shows 82.37 | true | true |

### S15 — Cancel-me market: 4 trades including a sell-all via Max (pass, 4.8 s)

Covers: `rpc:apply_trade`, `edge:trade-200-buy`, `edge:trade-200-sell`, `ui:trade-max`, `lmsr:quote-buy`, `lmsr:quote-sell`, `ui:trade-panel`, `ui:prices`, `analytics:trade_completed`, `inv:trade-ledger`, `inv:q-delta`, `inv:version`, `inv:positions`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | t13(carol buy cancel): UI quote shares = lmsr.quoteBuy shares | "10.84" | "10.84" |
| ✓ | t13(carol buy cancel): UI avg price = lmsr quote | "0.55" | "0.55" |
| ✓ | t13(carol buy cancel): UI success text | "Bought 10.84 Yes for 6.00." | "Bought 10.84 Yes for 6.00." |
| ✓ | t13(carol buy cancel): exactly one new trade row | true | true |
| ✓ | t13(carol buy cancel): trade side/user/outcome | ["buy","4239d919-844d-4e80-b446-2bc950ef222a","073c1ed2-fa03-4ed7-8af4-39f5aaf6d6e8","38211bc9-897c-4200-b015-76e04a511fc6"] | ["buy","4239d919-844d-4e80-b446-2bc950ef222a","073c1ed2-fa03-4ed7-8af4-39f5aaf6d6e8","38211bc9-897c-4200-b015-76e04a511fc6"] |
| ✓ | t13(carol buy cancel): trade cost = buy 6 (exact cents) | 600 | 600 |
| ✓ | t13(carol buy cancel): trade shares within 1e-9 of quote | 10.835084377664048 (±1e-9) | 10.835084377664 |
| ✓ | t13(carol buy cancel): trade price = tokens/shares | 0.5537566474672484 (±1e-9) | 0.553756647467248 |
| ✓ | t13(carol buy cancel): version +1 | 1 | 1 |
| ✓ | t13(carol buy cancel): q[Yes] moves by ±shares | 10.835084377664048 (±1e-9) | 10.835084377664 |
| ✓ | t13(carol buy cancel): q[No] unchanged | 0 (±1e-9) | 0 |
| ✓ | t13(carol buy cancel): traded q delta = shares | 10.835084377664048 (±1e-9) | 10.835084377664 |
| ✓ | t13(carol buy cancel): user balance delta = -6 | -600 | -600 |
| ✓ | t13(carol buy cancel): market account delta = 6 | 600 | 600 |
| ✓ | t13(carol buy cancel): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t13(carol buy cancel): user ledger row = −signed tokens | -600 | -600 |
| ✓ | t13(carol buy cancel): market ledger row = signed tokens | 600 | 600 |
| ✓ | t13(carol buy cancel): ledger rows are one txn | true | true |
| ✓ | t13(carol buy cancel): position shares updated | 10.835084377664048 (±1e-9) | 10.835084377664 |
| ✓ | t13(carol buy cancel): position avg_cost updated | 0.5537566474672484 (±1e-9) | 0.553756647467248 |
| ✓ | t13(carol buy cancel): Σ balances still 0 | 0 | 0 |
| ✓ | t13(carol buy cancel): every balance = ledger sum | true | true |
| ✓ | t13(carol buy cancel): displayed prices = prices(q_after, b) | ["0.61","0.39"] | ["0.61","0.39"] |
| ✓ | t13(carol buy cancel): header balance shows 94.19 | true | true |
| ✓ | t14(bob buy cancel): UI quote shares = lmsr.quoteBuy shares | "18.57" | "18.57" |
| ✓ | t14(bob buy cancel): UI avg price = lmsr quote | "0.48" | "0.48" |
| ✓ | t14(bob buy cancel): UI success text | "Bought 18.57 No for 9.00." | "Bought 18.57 No for 9.00." |
| ✓ | t14(bob buy cancel): exactly one new trade row | true | true |
| ✓ | t14(bob buy cancel): trade side/user/outcome | ["buy","69d56cdb-fcc4-478b-afca-383325f56fe9","2e07981f-811e-46de-b0df-fefe6eccc87d","38211bc9-897c-4200-b015-76e04a511fc6"] | ["buy","69d56cdb-fcc4-478b-afca-383325f56fe9","2e07981f-811e-46de-b0df-fefe6eccc87d","38211bc9-897c-4200-b015-76e04a511fc6"] |
| ✓ | t14(bob buy cancel): trade cost = buy 9 (exact cents) | 900 | 900 |
| ✓ | t14(bob buy cancel): trade shares within 1e-9 of quote | 18.569131002261745 (±1e-9) | 18.5691310022617 |
| ✓ | t14(bob buy cancel): trade price = tokens/shares | 0.4846753463532455 (±1e-9) | 0.484675346353245 |
| ✓ | t14(bob buy cancel): version +1 | 2 | 2 |
| ✓ | t14(bob buy cancel): q[Yes] unchanged | 10.835084377664 (±1e-9) | 10.835084377664 |
| ✓ | t14(bob buy cancel): q[No] moves by ±shares | 18.569131002261745 (±1e-9) | 18.5691310022617 |
| ✓ | t14(bob buy cancel): traded q delta = shares | 18.569131002261745 (±1e-9) | 18.5691310022617 |
| ✓ | t14(bob buy cancel): user balance delta = -9 | -900 | -900 |
| ✓ | t14(bob buy cancel): market account delta = 9 | 900 | 900 |
| ✓ | t14(bob buy cancel): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t14(bob buy cancel): user ledger row = −signed tokens | -900 | -900 |
| ✓ | t14(bob buy cancel): market ledger row = signed tokens | 900 | 900 |
| ✓ | t14(bob buy cancel): ledger rows are one txn | true | true |
| ✓ | t14(bob buy cancel): position shares updated | 18.569131002261745 (±1e-9) | 18.5691310022617 |
| ✓ | t14(bob buy cancel): position avg_cost updated | 0.4846753463532455 (±1e-9) | 0.484675346353245 |
| ✓ | t14(bob buy cancel): Σ balances still 0 | 0 | 0 |
| ✓ | t14(bob buy cancel): every balance = ledger sum | true | true |
| ✓ | t14(bob buy cancel): displayed prices = prices(q_after, b) | ["0.42","0.58"] | ["0.42","0.58"] |
| ✓ | t14(bob buy cancel): header balance shows 73.10 | true | true |
| ✓ | t15(owner buy cancel): UI quote shares = lmsr.quoteBuy shares | "26.98" | "26.98" |
| ✓ | t15(owner buy cancel): UI avg price = lmsr quote | "0.56" | "0.56" |
| ✓ | t15(owner buy cancel): UI success text | "Bought 26.98 Yes for 15.00." | "Bought 26.98 Yes for 15.00." |
| ✓ | t15(owner buy cancel): exactly one new trade row | true | true |
| ✓ | t15(owner buy cancel): trade side/user/outcome | ["buy","dec4bafc-cf97-4e53-b705-53bdd4670ced","073c1ed2-fa03-4ed7-8af4-39f5aaf6d6e8","38211bc9-897c-4200-b015-76e04a511fc6"] | ["buy","dec4bafc-cf97-4e53-b705-53bdd4670ced","073c1ed2-fa03-4ed7-8af4-39f5aaf6d6e8","38211bc9-897c-4200-b015-76e04a511fc6"] |
| ✓ | t15(owner buy cancel): trade cost = buy 15 (exact cents) | 1500 | 1500 |
| ✓ | t15(owner buy cancel): trade shares within 1e-9 of quote | 26.979799600302044 (±1e-9) | 26.979799600302 |
| ✓ | t15(owner buy cancel): trade price = tokens/shares | 0.5559715128437082 (±1e-9) | 0.555971512843708 |
| ✓ | t15(owner buy cancel): version +1 | 3 | 3 |
| ✓ | t15(owner buy cancel): q[Yes] moves by ±shares | 37.81488397796605 (±1e-9) | 37.8148839779661 |
| ✓ | t15(owner buy cancel): q[No] unchanged | 18.5691310022617 (±1e-9) | 18.5691310022617 |
| ✓ | t15(owner buy cancel): traded q delta = shares | 26.979799600302044 (±1e-9) | 26.979799600302098 |
| ✓ | t15(owner buy cancel): user balance delta = -15 | -1500 | -1500 |
| ✓ | t15(owner buy cancel): market account delta = 15 | 1500 | 1500 |
| ✓ | t15(owner buy cancel): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t15(owner buy cancel): user ledger row = −signed tokens | -1500 | -1500 |
| ✓ | t15(owner buy cancel): market ledger row = signed tokens | 1500 | 1500 |
| ✓ | t15(owner buy cancel): ledger rows are one txn | true | true |
| ✓ | t15(owner buy cancel): position shares updated | 26.979799600302044 (±1e-9) | 26.979799600302 |
| ✓ | t15(owner buy cancel): position avg_cost updated | 0.5559715128437082 (±1e-9) | 0.555971512843708 |
| ✓ | t15(owner buy cancel): Σ balances still 0 | 0 | 0 |
| ✓ | t15(owner buy cancel): every balance = ledger sum | true | true |
| ✓ | t15(owner buy cancel): displayed prices = prices(q_after, b) | ["0.68","0.32"] | ["0.68","0.32"] |
| ✓ | t15(owner buy cancel): header balance shows 75.00 | true | true |
| ✓ | t16(carol sell cancel): Max fills the exact holding | "10.835084377664" | "10.835084377664" |
| ✓ | t16(carol sell cancel): UI quote proceeds = lmsr.quoteSell tokens | "6.87 tokens" | "6.87 tokens" |
| ✓ | t16(carol sell cancel): UI avg price = lmsr quote | "0.63" | "0.63" |
| ✓ | t16(carol sell cancel): UI success text | "Sold 10.84 Yes for 6.87." | "Sold 10.84 Yes for 6.87." |
| ✓ | t16(carol sell cancel): exactly one new trade row | true | true |
| ✓ | t16(carol sell cancel): trade side/user/outcome | ["sell","4239d919-844d-4e80-b446-2bc950ef222a","073c1ed2-fa03-4ed7-8af4-39f5aaf6d6e8","38211bc9-897c-4200-b015-76e04a511fc6"] | ["sell","4239d919-844d-4e80-b446-2bc950ef222a","073c1ed2-fa03-4ed7-8af4-39f5aaf6d6e8","38211bc9-897c-4200-b015-76e04a511fc6"] |
| ✓ | t16(carol sell cancel): trade cost = sell 6.87 (exact cents) | -687 | -687 |
| ✓ | t16(carol sell cancel): trade shares within 1e-9 of quote | 10.835084377664 (±1e-9) | 10.835084377664 |
| ✓ | t16(carol sell cancel): trade price = tokens/shares | 0.6340513613500022 (±1e-9) | 0.634051361350002 |
| ✓ | t16(carol sell cancel): version +1 | 4 | 4 |
| ✓ | t16(carol sell cancel): q[Yes] moves by ±shares | 26.979799600302098 (±1e-9) | 26.9797996003021 |
| ✓ | t16(carol sell cancel): q[No] unchanged | 18.5691310022617 (±1e-9) | 18.5691310022617 |
| ✓ | t16(carol sell cancel): traded q delta = shares | -10.835084377664 (±1e-9) | -10.835084377663996 |
| ✓ | t16(carol sell cancel): user balance delta = 6.87 | 687 | 687 |
| ✓ | t16(carol sell cancel): market account delta = -6.87 | -687 | -687 |
| ✓ | t16(carol sell cancel): ledger has 2 trade rows summing to 0 | [2,0] | [2,0] |
| ✓ | t16(carol sell cancel): user ledger row = −signed tokens | 687 | 687 |
| ✓ | t16(carol sell cancel): market ledger row = signed tokens | -687 | -687 |
| ✓ | t16(carol sell cancel): ledger rows are one txn | true | true |
| ✓ | t16(carol sell cancel): position shares updated | 0 (±1e-9) | 4.79616346638068e-14 |
| ✓ | t16(carol sell cancel): position avg_cost updated | 0 (±1e-9) | 0 |
| ✓ | t16(carol sell cancel): Σ balances still 0 | 0 | 0 |
| ✓ | t16(carol sell cancel): every balance = ledger sum | true | true |
| ✓ | t16(carol sell cancel): displayed prices = prices(q_after, b) | ["0.58","0.42"] | ["0.58","0.42"] |
| ✓ | t16(carol sell cancel): header balance shows 101.06 | true | true |
| ✓ | at least 10 trades ran | true | true |

### S16 — Negative paths: UI overspend blocked; direct function 402/400/401/405/409-share/404; gates (pass, 1.6 s)

Covers: `ui:overspend`, `edge:trade-402`, `edge:trade-400`, `edge:trade-401`, `edge:trade-405`, `edge:trade-409-shares`, `edge:trade-404`, `inv:no-side-effects`, `route:resolve-gate`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | overspend UI: problem message shown | true | true |
| ✓ | overspend UI: submit disabled | true | true |
| ✓ | direct buy amount > balance → 402 | 402 | 402 |
| ✓ | direct 402 code JM402 | "JM402" | "JM402" |
| ✓ | non-cent amount → 400 | 400 | 400 |
| ✓ | direct 400 code JM400 | "JM400" | "JM400" |
| ✓ | non-member buy → 404 | 404 | 404 |
| ✓ | direct 404 code JM404 | "JM404" | "JM404" |
| ✓ | selling more than held → 409 | 409 | 409 |
| ✓ | direct 409 code JM409 | "JM409" | "JM409" |
| ✓ | GET trade → 405 | 405 | 405 |
| ✓ | 405 code JM405 | "JM405" | "JM405" |
| ✓ | POST without bearer → 401 | 401 | 401 |
| ✓ | 401 code JM401 | "JM401" | "JM401" |
| ✓ | rejected trades: version unchanged | 7 | 7 |
| ✓ | rejected trades: trade count unchanged | 7 | 7 |
| ✓ | rejected trades: balances unchanged | [2050,2484,8237,7310,7500,2313,10106,-40000] | [2050,2484,8237,7310,7500,2313,10106,-40000] |
| ✓ | rejected trades: q unchanged | [12.4025930801268,11.7463693326426] | [12.4025930801268,11.7463693326426] |
| ✓ | user balances non-negative | true | true |
| ✓ | non-author resolve page gated | 0 | 0 |

### S17 — Per-market LMSR invariants: priceHistory replay, telescoping cost, market account = Σ trade costs (pass, 0.3 s)

Covers: `lmsr:replay`, `lmsr:telescoping`, `inv:market-account`, `inv:txn-pairs`, `inv:balance-eq-ledger`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | binary: priceHistory replay ends at prices(db q) | [0.5065618607149686,0.49343813928503144] (±1e-12) | [0.5065618607149676,0.49343813928503244] |
| ✓ | binary: replayed q = DB q | [12.4025930801268,11.7463693326426] (±1e-9) | [12.402593080126799,11.7463693326427] |
| ✓ | binary: Σ costs vs C(q_end)−C(q0) within 0.01×sells | 0 (±0.030000001) | 0.011559791862275404 |
| ✓ | binary: floor rounding never favors the trader (Σcost ≥ ΔC) | true | true |
| ✓ | binary: market account = Σ signed trade costs | 2050 | 2050 |
| ✓ | binary: market account trade ledger sums to Σcost | 2050 | 2050 |
| ✓ | binary: one market-side trade ledger row per trade | 7 | 7 |
| ✓ | multi: priceHistory replay ends at prices(db q) | [0.3748877519999742,0.24577359689165243,0.37933865110837345] (±1e-12) | [0.37488775199997426,0.24577359689165237,0.37933865110837334] |
| ✓ | multi: replayed q = DB q | [27.7698447573851,17.2144477863821,28.0649120447914] (±1e-9) | [27.76984475738511,17.2144477863821,28.0649120447914] |
| ✓ | multi: Σ costs vs C(q_end)−C(q0) within 0.01×sells | 0 (±0.010000001) | 0.007246813833571508 |
| ✓ | multi: floor rounding never favors the trader (Σcost ≥ ΔC) | true | true |
| ✓ | multi: market account = Σ signed trade costs | 2484 | 2484 |
| ✓ | multi: market account trade ledger sums to Σcost | 2484 | 2484 |
| ✓ | multi: one market-side trade ledger row per trade | 5 | 5 |
| ✓ | cancel: priceHistory replay ends at prices(db q) | [0.5833222760380421,0.41667772396195785] (±1e-12) | [0.5833222760380412,0.41667772396195873] |
| ✓ | cancel: replayed q = DB q | [26.9797996003021,18.5691310022617] (±1e-9) | [26.979799600302005,18.5691310022617] |
| ✓ | cancel: Σ costs vs C(q_end)−C(q0) within 0.01×sells | 0 (±0.010000001) | 0.0034935068040695683 |
| ✓ | cancel: floor rounding never favors the trader (Σcost ≥ ΔC) | true | true |
| ✓ | cancel: market account = Σ signed trade costs | 2313 | 2313 |
| ✓ | cancel: market account trade ledger sums to Σcost | 2313 | 2313 |
| ✓ | cancel: one market-side trade ledger row per trade | 4 | 4 |
| ✓ | every ledger txn is 2 rows summing to 0 | 0 | 0 |
| ✓ | every balance = ledger sum | true | true |
| ✓ | Σ balances = 0 | 0 | 0 |

### S18 — Standings page, header rank chip, board leaderboard, /app card and Members balances match currentStandings (pass, 1.0 s)

Covers: `route:standings`, `standings:current`, `ui:standings-card`, `ui:header-rank`, `ui:board-leaderboard`, `ui:app-card-rank`, `ui:members-list`, `ui:header-balance`, `analytics:standings_viewed`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | standings table row count | 4 | 4 |
| ✓ | row 1: rank | 1 | 1 |
| ✓ | row 1: member e2e_1cch_bob | true | true |
| ✓ | own row is marked 'you' | true | true |
| ✓ | row 1: net worth 101.51 | "101.51" | "101.51" |
| ✓ | row 1: cash 73.10 | "73.10" | "73.10" |
| ✓ | row 1: in play 28.41 | "28.41" | "28.41" |
| ✓ | row 2: rank | 2 | 2 |
| ✓ | row 2: member e2e_1cch_carol | true | true |
| ✓ | row 2: net worth 101.06 | "101.06" | "101.06" |
| ✓ | row 2: cash 101.06 | "101.06" | "101.06" |
| ✓ | row 2: in play 0.00 | "0.00" | "0.00" |
| ✓ | row 3: rank | 3 | 3 |
| ✓ | row 3: member e2e_1cch_owner | true | true |
| ✓ | row 3: net worth 100.53 | "100.53" | "100.53" |
| ✓ | row 3: cash 75.00 | "75.00" | "75.00" |
| ✓ | row 3: in play 25.53 | "25.53" | "25.53" |
| ✓ | row 4: rank | 4 | 4 |
| ✓ | row 4: member e2e_1cch_alice | true | true |
| ✓ | row 4: net worth 100.01 | "100.01" | "100.01" |
| ✓ | row 4: cash 82.37 | "82.37" | "82.37" |
| ✓ | row 4: in play 17.64 | "17.64" | "17.64" |
| ✓ | header rank chip aria-label | "Rank 1 of 4. Open standings." | "Rank 1 of 4. Open standings." |
| ✓ | header rank chip text | "#1/4" | "#1/4" |
| ✓ | header balance = DB balance | true | true |
| ✓ | standings card shows your rank | true | true |
| ✓ | standings card shows your net worth | true | true |
| ✓ | board leaderboard: e2e_1cch_bob 101.51 | true | true |
| ✓ | board leaderboard: e2e_1cch_carol 101.06 | true | true |
| ✓ | board leaderboard: e2e_1cch_owner 100.53 | true | true |
| ✓ | board leaderboard: e2e_1cch_alice 100.01 | true | true |
| ✓ | /app card shows '#rank of N' | true | true |
| ✓ | /app card shows your cash | true | true |
| ✓ | members list count | 4 | 4 |
| ✓ | members list: e2e_1cch_owner shows 75.00 | true | true |
| ✓ | members list: e2e_1cch_alice shows 82.37 | true | true |
| ✓ | members list: e2e_1cch_bob shows 73.10 | true | true |
| ✓ | members list: e2e_1cch_carol shows 101.06 | true | true |

### S19 — Owner resolves the binary market as Yes with a markdown write-up and an uploaded PNG evidence file (fail, 2.0 s)

Covers: `route:resolve`, `rpc:resolve_market`, `rpc:add_resolution_evidence`, `ui:evidence`, `ui:markdown`, `ui:resolved`, `settle:payouts`, `settle:winners-zeroed`, `settle:losers-zeroed`, `settle:sweep`, `lmsr:mm-loss-bound`, `edge:trade-409-closed`, `analytics:other`, `analytics:market_resolved`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | markdown preview renders heading | "Result" | "Result" |
| ✓ | markdown preview renders bold | "Yes" | "Yes" |
| ✓ | markdown link text | "source" | "source" |
| ✓ | markdown link rel includes nofollow | true | true |
| ✓ | markdown link target _blank | "_blank" | "_blank" |
| ✓ | evidence row recorded | {"storage_path":"a9efba67-1aac-4877-9828-1e1862cf8ec4/cfa3aab6-cd5e-4e8a-8f8d-c8335835cb06/8e7ec562-278c-4466-847c-4d26d2ccb600-e2e-20261218-075456-1cch.png"… | {"storage_path":"a9efba67-1aac-4877-9828-1e1862cf8ec4/cfa3aab6-cd5e-4e8a-8f8d-c8335835cb06/8e7ec562-278c-4466-847c-4d26d2ccb600-e2e-20261218-075456-1cch.png"… |
| ✓ | evidence stored under <jolly>/<market>/ | true | true |
| ✓ | storage object exists with PNG size | [99] | [99] |
| ✓ | UI resolved banner names winner and resolver | true | true |
| ✓ | UI shows Paid out | true | true |
| ✓ | UI resolved write-up markdown visible | true | true |
| ✓ | UI evidence image rendered via signed URL | true | true |
| ✓ | resolve binary: market status resolved | "resolved" | "resolved" |
| ✓ | resolve binary: version +1 | 8 | 8 |
| ✓ | resolve binary: resolved_at set | true | true |
| ✓ | resolve binary: resolution row | [["bffd1f31-ac9a-4df2-991a-4d7695e127b8","## Result\n\nThe **Yes** side wins the synthetic market.\n\n- Verified by: [source](https://example.com/source)\n",… | [["bffd1f31-ac9a-4df2-991a-4d7695e127b8","## Result\n\nThe **Yes** side wins the synthetic market.\n\n- Verified by: [source](https://example.com/source)\n",… |
| ✓ | resolve binary: payout ledger = round(shares,2) per winner | [["a22fc692-69d8-4ad6-826f-42f388454710",2026],["d2c1de34-45c5-4aea-938c-e61504a778fd",1332]] | [["a22fc692-69d8-4ad6-826f-42f388454710",2026],["d2c1de34-45c5-4aea-938c-e61504a778fd",1332]] |
| ✓ | resolve binary: winner d2c1de34 balance +13.32 | 1332 | 1332 |
| ✓ | resolve binary: winner a22fc692 balance +20.26 | 2026 | 2026 |
| ✓ | resolve binary: non-winner debeb3e6 balance unchanged | 7310 | 7310 |
| ✓ | resolve binary: non-winner 41181ea0 balance unchanged | 10106 | 10106 |
| ✓ | resolve binary: winning positions zeroed | [] | [] |
| ✗ | resolve binary: all positions zeroed after resolution | [] | [["69d56cdb-fcc4-478b-afca-383325f56fe9","e4c9dedf-68ff-4603-835d-a7d66fd4728d",11.7463693326427]] |
| ✓ | resolve binary: sweep moves market remainder -1308c to/from treasury | 1308 | 1308 |
| ✓ | resolve binary: sweep rows are a balanced pair (or none when 0) | true | true |
| ✓ | resolve binary: market account ends at 0 | 0 | 0 |
| ✓ | resolve binary: market-maker loss 13.08 ≤ maxSubsidy 30.10 (+payout rounding) | true | true |
| ✓ | resolve binary: Σ balances = 0 after settlement | 0 | 0 |
| ✓ | resolve binary: every balance = ledger sum after settlement | true | true |
| ✓ | resolve binary: ledger txns balanced | 0 | 0 |
| ✗ | settled binary modal shows no stale 'Your position' for loser bob | 0 | 1 |
| ✓ | UI Paid out lists e2e_1cch_alice +20.26 | true | true |
| ✓ | UI Paid out lists e2e_1cch_owner +13.32 | true | true |
| ✓ | trade on resolved market → 409 JM409 | [409,"JM409"] | [409,"JM409"] |

### S20 — Market-author member Alice resolves her multiple-choice market as Green (fail, 1.2 s)

Covers: `route:resolve`, `rpc:resolve_market`, `ui:resolved`, `settle:payouts`, `settle:winners-zeroed`, `settle:losers-zeroed`, `settle:sweep`, `lmsr:mm-loss-bound`, `analytics:market_resolved`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | UI shows resolved Green + Paid out | true | true |
| ✓ | resolve multi: market status resolved | "resolved" | "resolved" |
| ✓ | resolve multi: version +1 | 6 | 6 |
| ✓ | resolve multi: resolved_at set | true | true |
| ✓ | resolve multi: resolution row | [["fa8cb3d4-7f04-4c73-86ca-df9004c77699","Green won — synthetic test resolution by the market author.","57999fe3-9a0d-4e3c-a3dc-0370b64a43cd"]] | [["fa8cb3d4-7f04-4c73-86ca-df9004c77699","Green won — synthetic test resolution by the market author.","57999fe3-9a0d-4e3c-a3dc-0370b64a43cd"]] |
| ✓ | resolve multi: payout ledger = round(shares,2) per winner | [["debeb3e6-eaf2-42b5-8297-9502bc549086",1721]] | [["debeb3e6-eaf2-42b5-8297-9502bc549086",1721]] |
| ✓ | resolve multi: winner debeb3e6 balance +17.21 | 1721 | 1721 |
| ✓ | resolve multi: non-winner 41181ea0 balance unchanged | 10106 | 10106 |
| ✓ | resolve multi: non-winner a22fc692 balance unchanged | 10263 | 10263 |
| ✓ | resolve multi: non-winner d2c1de34 balance unchanged | 8832 | 8832 |
| ✓ | resolve multi: winning positions zeroed | [] | [] |
| ✗ | resolve multi: all positions zeroed after resolution | [] | [["dec4bafc-cf97-4e53-b705-53bdd4670ced","df52ce5a-41c3-41f9-bae2-f352022cc666",8.10904649805341],["69d56cdb-fcc4-478b-afca-383325f56fe9","9c5a61c9-25ba-403b… |
| ✓ | resolve multi: sweep moves market remainder 763c to/from treasury | -763 | -763 |
| ✓ | resolve multi: sweep rows are a balanced pair (or none when 0) | true | true |
| ✓ | resolve multi: market account ends at 0 | 0 | 0 |
| ✓ | resolve multi: market-maker loss -7.63 ≤ maxSubsidy 27.47 (+payout rounding) | true | true |
| ✓ | resolve multi: Σ balances = 0 after settlement | 0 | 0 |
| ✓ | resolve multi: every balance = ledger sum after settlement | true | true |
| ✓ | resolve multi: ledger txns balanced | 0 | 0 |

### S21 — Owner cancels the third market via the resolve page; refunds = max(0, net cost) (pass, 1.0 s)

Covers: `route:resolve`, `rpc:cancel_market`, `ui:cancelled`, `settle:refunds`, `settle:cancel-zeroed`, `settle:sweep`, `lmsr:mm-loss-bound`, `edge:trade-409-closed`, `analytics:market_cancelled`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | UI cancelled banner + reason | true | true |
| ✓ | cancelled: status | "cancelled" | "cancelled" |
| ✓ | cancelled: version +1 | 5 | 5 |
| ✓ | cancelled: reason stored | "Synthetic cancellation — ambiguous question." | "Synthetic cancellation — ambiguous question." |
| ✓ | refunds = max(0, net cost) per trader | [["d2c1de34-45c5-4aea-938c-e61504a778fd",1500],["debeb3e6-eaf2-42b5-8297-9502bc549086",900]] | [["d2c1de34-45c5-4aea-938c-e61504a778fd",1500],["debeb3e6-eaf2-42b5-8297-9502bc549086",900]] |
| ✓ | refundee debeb3e6 balance +9 | 900 | 900 |
| ✓ | refundee d2c1de34 balance +15 | 1500 | 1500 |
| ✓ | all positions zeroed on cancel | [] | [] |
| ✓ | sweep moves market remainder to/from treasury | 87 | 87 |
| ✓ | market account ends at 0 | 0 | 0 |
| ✓ | cancelled: market-maker loss 0.87 ≤ maxSubsidy 17.33 | true | true |
| ✓ | Σ balances = 0 after cancel | 0 | 0 |
| ✓ | every balance = ledger sum after cancel | true | true |
| ✓ | trade on cancelled market → 409 JM409 | [409,"JM409"] | [409,"JM409"] |

### S22 — Final money invariants: every user balance = 100 + Σ ledger, settled market accounts 0, Σ jolly = 0 (fail, 0.2 s)

Covers: `inv:conservation`, `inv:balance-eq-ledger`, `inv:txn-pairs`, `inv:user-nonneg`, `inv:treasury-mint`, `inv:market-account`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | Σ balances = 0 | 0 | 0 |
| ✓ | account user 41181ea0 balance = ledger sum | 10106 | 10106 |
| ✓ | account user a22fc692 balance = ledger sum | 10263 | 10263 |
| ✓ | account market d130aa6e balance = ledger sum | 0 | 0 |
| ✓ | account market 09487e28 balance = ledger sum | 0 | 0 |
| ✓ | account user d2c1de34 balance = ledger sum | 10332 | 10332 |
| ✓ | account user debeb3e6 balance = ledger sum | 9931 | 9931 |
| ✓ | account treasury 1cd4850d balance = ledger sum | -40632 | -40632 |
| ✓ | account market 38211bc9 balance = ledger sum | 0 | 0 |
| ✓ | e2e_1cch_owner: granted 100 and balance = 100 + Σ ledger | [10000,10332,10332] | [10000,10332,10332] |
| ✓ | e2e_1cch_owner: balance non-negative | true | true |
| ✓ | e2e_1cch_alice: granted 100 and balance = 100 + Σ ledger | [10000,10263,10263] | [10000,10263,10263] |
| ✓ | e2e_1cch_alice: balance non-negative | true | true |
| ✓ | e2e_1cch_bob: granted 100 and balance = 100 + Σ ledger | [10000,9931,9931] | [10000,9931,9931] |
| ✓ | e2e_1cch_bob: balance non-negative | true | true |
| ✓ | e2e_1cch_carol: granted 100 and balance = 100 + Σ ledger | [10000,10106,10106] | [10000,10106,10106] |
| ✓ | e2e_1cch_carol: balance non-negative | true | true |
| ✓ | all markets settled | ["cancelled","resolved","resolved"] | ["cancelled","resolved","resolved"] |
| ✓ | all market accounts 0 | [0,0,0] | [0,0,0] |
| ✓ | no negative user balances | true | true |
| ✓ | every ledger txn is two rows summing to 0 | 0 | 0 |
| ✗ | outstanding positions zero in resolved/cancelled markets | 0 | 4 |

### S23 — Post-settlement standings equal cash; analytics events recorded for every funnel step (pass, 0.5 s)

Covers: `route:standings`, `standings:settled`, `ui:header-rank`, `rpc:track_event`, `analytics:signup_completed`, `analytics:jolly_created`, `analytics:invite_accepted`, `analytics:trade_completed`, `analytics:market_resolved`, `analytics:market_cancelled`, `analytics:standings_viewed`, `analytics:invite_viewed`, `analytics:market_created`, `analytics:other`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | settled standings: net worth = cash for all | true | true |
| ✓ | standings rows after settlement | 4 | 4 |
| ✓ | settled row 1: rank | 1 | 1 |
| ✓ | settled row 1: net worth = cash 103.32 | "103.32" | "103.32" |
| ✓ | settled row 1: in play 0.00 | "0.00" | "0.00" |
| ✓ | settled row 2: rank | 2 | 2 |
| ✓ | settled row 2: net worth = cash 102.63 | "102.63" | "102.63" |
| ✓ | settled row 2: in play 0.00 | "0.00" | "0.00" |
| ✓ | settled row 3: rank | 3 | 3 |
| ✓ | settled row 3: net worth = cash 101.06 | "101.06" | "101.06" |
| ✓ | settled row 3: in play 0.00 | "0.00" | "0.00" |
| ✓ | settled row 4: rank | 4 | 4 |
| ✓ | settled row 4: net worth = cash 99.31 | "99.31" | "99.31" |
| ✓ | settled row 4: in play 0.00 | "0.00" | "0.00" |
| ✓ | settled header rank chip | "#3/4" | "#3/4" |
| ✓ | analytics signup_completed recorded | 5 | 5 |
| ✓ | analytics jolly_created recorded | 1 | 1 |
| ✓ | analytics invite_accepted recorded | 3 | 3 |
| ✓ | analytics trade_completed recorded | 16 | 16 |
| ✓ | analytics market_resolved recorded | 2 | 2 |
| ✓ | analytics market_cancelled recorded | 1 | 1 |
| ✓ | analytics market_created recorded | 3 | 3 |
| ✓ | analytics invite_link_created recorded | 2 | 2 |
| ✓ | analytics market_maker_granted recorded | 1 | 1 |
| ✓ | analytics evidence_uploaded recorded | 1 | 1 |
| ✓ | analytics standings_viewed recorded (≥2 views) | true | true |
| ✓ | analytics invite_viewed recorded (≥5 views incl. signed-out) | true | true |
| ✓ | invite_viewed states include valid and invalid | true | true |
| ✓ | signed-out invite views carry pinned anon ids | true | true |
| ✓ | pinned anon id used by alice | true | true |
| ✓ | pinned anon id used by bob | true | true |
| ✓ | pinned anon id used by carol | true | true |
| ✓ | pinned anon id used by outsider | true | true |
| ✓ | signup_completed props via_invite per persona | [false,true,false] | [false,true,false] |

### S24 — Cleanup: remove evidence objects, purge synthetic Jolly and users (pass, 0.5 s)

Covers: `ops:cleanup`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | cleanup errors | [] | [] |
| ✓ | evidence objects removed | 1 | 1 |
| ✓ | synthetic Jolly purged | ["a9efba67-1aac-4877-9828-1e1862cf8ec4"] | ["a9efba67-1aac-4877-9828-1e1862cf8ec4"] |
| ✓ | synthetic users purged (every run user found) | 5 | 5 |

### S25 — Artifact audit (read-only SQL): zero rows for the run (pass, 0.3 s)

Covers: `ops:audit`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | audit jollies = 0 | 0 | 0 |
| ✓ | audit accounts = 0 | 0 | 0 |
| ✓ | audit memberships = 0 | 0 | 0 |
| ✓ | audit markets = 0 | 0 | 0 |
| ✓ | audit outcomes = 0 | 0 | 0 |
| ✓ | audit trades = 0 | 0 | 0 |
| ✓ | audit positions = 0 | 0 | 0 |
| ✓ | audit ledger_entries = 0 | 0 | 0 |
| ✓ | audit invites = 0 | 0 | 0 |
| ✓ | audit resolutions = 0 | 0 | 0 |
| ✓ | audit resolution_evidence = 0 | 0 | 0 |
| ✓ | audit market_maker_grants = 0 | 0 | 0 |
| ✓ | audit profiles = 0 | 0 | 0 |
| ✓ | audit auth.users = 0 | 0 | 0 |
| ✓ | audit analytics_events = 0 | 0 | 0 |
| ✓ | audit storage.objects (evidence) = 0 | 0 | 0 |
| ✓ | audit total rows left | 0 | 0 |

