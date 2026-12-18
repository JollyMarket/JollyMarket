# Concurrency and saturation stress run `20261218-133400-c812`

- Base URL: (API only — no app server) · Supabase: ftnbnbvysnaacadjwqix.supabase.co
- Started 2026-12-18T13:34:00.359Z · 112.0 s
- Steps: **13/13 passed** · Checks: **390/390 passed**, 0 failed
- Coverage: **10/10 features covered**, 10 passing, 0 uncovered
- Artifact audit: **0 rows left**

## Failures

None.

## Steps

| Step | Title | Result | Checks | Time |
|---|---|---|---|---|
| X01 | "Ten members join; six markets" | pass | 2/2 | 93.6 s |
| X02 | "9 members buy 5 YES at the same instant, three rounds" | pass | 28/28 | 2.6 s |
| X03 | "One member fires 6 parallel 30-token buys with 100 tokens" | pass | 4/4 | 0.6 s |
| X04 | "One member fires 5 parallel sells of 40% of a position" | pass | 15/15 | 0.7 s |
| X05 | "Mixed buy/sell storm on both outcomes, 9 members × 3 waves" | pass | 14/14 | 2.0 s |
| X06 | "Cent boundaries: 0.01 round trip, dust sell, share epsilon, exact-balance buy" | pass | 29/29 | 1.9 s |
| X07 | "Saturation b=1: one 900-token buy takes NO to exactly 0, probe both sides, sell back across the curve" | pass | 37/37 | 1.6 s |
| X08 | "Saturation b=5: ramp to 1 − 1e-60, buy the near-impossible side, swing back" | pass | 57/57 | 2.5 s |
| X09 | "Saturation, 3 outcomes b=5: Alpha → 1, trade Gamma/Beta/Alpha at the extremes" | pass | 42/42 | 1.7 s |
| X10 | "Resolve four and cancel two of the stressed markets" | pass | 137/137 | 4.2 s |
| X11 | "Final money invariants across the whole Jolly" | pass | 6/6 | 0.1 s |
| X12 | "Cleanup: purge synthetic Jolly and users" | pass | 3/3 | 0.2 s |
| X13 | "Artifact audit (read-only SQL): zero rows for the run" | pass | 16/16 | 0.3 s |

## Coverage matrix

| Area | Feature | Steps | Status |
|---|---|---|---|
| edge | `edge:trade-stale-retry` trade stale-quote retry under concurrency | X02 | ✅ covered |
| invariant | `inv:concurrent-buys` Parallel buys on one market serialize: version = successes, q = Σ shares, same prices as a serial replay | X02 | ✅ covered |
| invariant | `inv:double-spend` Parallel buys by one user can never overspend the balance | X03 | ✅ covered |
| invariant | `inv:oversell` Parallel sells by one user can never sell more than held | X04 | ✅ covered |
| invariant | `inv:storm` Mixed buy/sell storm on both outcomes keeps every money and position invariant | X05, X11 | ✅ covered |
| lmsr | `lmsr:saturation` Prices ≈ 0/1 (b = 1, 5; binary and 3-outcome): finite quotes, clean rejections, no side effects | X01, X07, X08, X09 | ✅ covered |
| lmsr | `lmsr:dust` Cent boundaries: 0.01 round trip, exact-balance buy, balance + 0.01 → 402, share epsilon | X06 | ✅ covered |
| settlement | `settle:saturated` Resolve and cancel saturated markets: payouts, sweep to 0, Σ = 0, loss ≤ subsidy | X10 | ✅ covered |
| ops | `ops:cleanup` Evidence removal + purge_synthetic_jolly + purge_synthetic_users | X12 | ✅ covered |
| ops | `ops:audit` Read-only artifact audit: zero rows left | X13 | ✅ covered |

## Cleanup and artifact audit

Purged 1 Jolly(ies), 10 user(s), 0 evidence object(s).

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

## Parallel buys (X02): 9 members, 5 tokens each, same instant

| Round | Committed | Busy (409) | Slowest ms |
|---|---|---|---|
| 1 | 5 | 4 | 1104 |
| 2 | 3 | 6 | 609 |
| 3 | 4 | 5 | 503 |

## Saturation probes (X07–X09)

| Market | Trade | Status | Code | Tokens | Shares | Prices after | Message |
|---|---|---|---|---|---|---|---|
| b=1 | u06 buy YES 900 from 0.50 | 200 |  | 900 | 900.6931 | 1 / 0 |  |
| b=1 | u07 buy YES 1 at price 1 | 400 | JM400 | — | — | — | quote outside price bounds |
| b=1 | u07 buy NO 0.01 at price 0 | 400 | JM400 | — | — | — | cannot price this trade: shares is not representable (market too far out of range) |
| b=1 | u08 buy NO 1 at price 0 | 400 | JM400 | — | — | — | cannot price this trade: shares is not representable (market too far out of range) |
| b=1 | u06 sell 1e-6 YES (dust at price 1) | 400 | JM400 | — | — | — | too small to sell: proceeds round down to 0 |
| b=1 | u06 sell 50% of YES at price 1 | 200 |  | 450.34 | 450.3466 | 1 / 2.61e-196 |  |
| b=1 | u06 sell the rest of YES | 200 |  | 449.65 | 450.3466 | 5.00e-1 / 5.00e-1 |  |
| b=5 | u04 buy YES 25 | 200 |  | 25 | 28.4489 | 9.97e-1 / 3.37e-3 |  |
| b=5 | u05 buy YES 100 | 200 |  | 100 | 100.0169 | 1.00e+0 / 6.94e-12 |  |
| b=5 | u06 buy YES 700 | 200 |  | 700 | 700 | 1 / 1.10e-72 |  |
| b=5 | u07 buy YES 1 at price ≈ 1 | 400 | JM400 | — | — | — | quote outside price bounds |
| b=5 | u07 buy NO 0.01 at price ≈ 1e-61 (huge leverage) | 200 |  | 0.01 | 797.3977 | 9.98e-1 / 2.00e-3 |  |
| b=5 | u07 buy NO 5 | 200 |  | 5 | 33.7905 | 3.67e-1 / 6.33e-1 |  |
| b=5 | u04 sell 50% of YES | 200 |  | 2.12 | 14.2244 | 3.26e-2 / 9.67e-1 |  |
| b=5 | u08 buy NO 1000 (swing the price to the other side) | 200 |  | 1,000 | 1,000.1659 | 4.52e-89 / 1 |  |
| b=5 | u09 buy YES 1 at the flipped price | 200 |  | 1 | 1,009.5739 | 1.81e-1 / 8.19e-1 |  |
| b=5 | u07 sell all NO | 200 |  | 8.53 | 831.1882 | 1 / 2.88e-72 |  |
| b=5×3 | u04 buy Alpha 700 | 200 |  | 700 | 705.4931 | 1 / 5.27e-62 / 5.27e-62 |  |
| b=5×3 | u05 buy Gamma 1 at price ≈ 1e-60 | 200 |  | 1 | 697.9542 | 8.19e-1 / 4.31e-62 / 1.81e-1 |  |
| b=5×3 | u06 buy Beta 0.01 | 200 |  | 0.01 | 675.425 | 8.17e-1 / 2.00e-3 / 1.81e-1 |  |
| b=5×3 | u07 buy Alpha 1 at price ≈ 1 | 200 |  | 1 | 1.1989 | 8.50e-1 / 1.64e-3 / 1.48e-1 |  |
| b=5×3 | u04 sell 10% of Alpha | 200 |  | 9.49 | 70.5493 | 4.23e-6 / 1.09e-2 / 9.89e-1 |  |
| b=5×3 | u05 sell all Gamma | 200 |  | 22.58 | 697.9542 | 3.87e-4 / 1.00e+0 / 2.15e-59 |  |

## Notes

- Storm responses: {"200":13,"400":0,"402":0,"409":14,"other":0}.
- b=5 after the ramp: prices = [1,1.0974392540070851e-72].
- b=5 after the swing: prices = [4.515548258967617e-89,1].
- 3-outcome after the ramp: prices = [1,5.268066867578123e-62,5.268066867578123e-62].
- sat b=1 resolve: cash 0.01, paid 0 to 0 holder(s), treasury Δ 0.01.
- sat b=5 resolve: cash 1820.36, paid 1000.17 to 1 holder(s), treasury Δ 820.19.
- conc resolve: cash 110.64, paid 98.06 to 8 holder(s), treasury Δ 12.58.
- dust resolve: cash 11, paid 0 to 0 holder(s), treasury Δ 11.
- sat 3-outcome cancel: cash 669.94, paid 691.52 to 3 holder(s), treasury Δ -21.58.
- conc2 cancel: cash 94, paid 94 to 2 holder(s), treasury Δ 0.

## Step details

### X01 — Ten members join; six markets (pass, 93.6 s)

Covers: `lmsr:saturation`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | market b values | [25,25,25,1,5,5] | [25,25,25,1,5,5] |
| ✓ | owner 100, members 2000 | [100,2000,2000,2000,2000,2000,2000,2000,2000,2000] | [100,2000,2000,2000,2000,2000,2000,2000,2000,2000] |

### X02 — 9 members buy 5 YES at the same instant, three rounds (pass, 2.6 s)

Covers: `inv:concurrent-buys`, `edge:trade-stale-retry`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | round 1: every response is 200 or 409 (busy) | true | true |
| ✓ | round 1: at least one trade committed | true | true |
| ✓ | round 2: every response is 200 or 409 (busy) | true | true |
| ✓ | round 2: at least one trade committed | true | true |
| ✓ | round 3: every response is 200 or 409 (busy) | true | true |
| ✓ | round 3: at least one trade committed | true | true |
| ✓ | committed buys equal a serial replay ordered by price (shares and prices) | 0 | 0 |
| ✓ | version = number of successful buys | 12 | 12 |
| ✓ | q[Yes] = Σ shares of successful buys | 76.16818199047387 (±1e-9) | 76.1681819904739 |
| ✓ | u02: balance = 2000 − 5 × successes (409s cost nothing) | 1995 | 1995 |
| ✓ | u03: balance = 2000 − 5 × successes (409s cost nothing) | 1995 | 1995 |
| ✓ | u04: balance = 2000 − 5 × successes (409s cost nothing) | 1990 | 1990 |
| ✓ | u05: balance = 2000 − 5 × successes (409s cost nothing) | 1985 | 1985 |
| ✓ | u06: balance = 2000 − 5 × successes (409s cost nothing) | 1995 | 1995 |
| ✓ | u07: balance = 2000 − 5 × successes (409s cost nothing) | 2000 | 2000 |
| ✓ | u08: balance = 2000 − 5 × successes (409s cost nothing) | 1995 | 1995 |
| ✓ | u09: balance = 2000 − 5 × successes (409s cost nothing) | 1990 | 1990 |
| ✓ | u10: balance = 2000 − 5 × successes (409s cost nothing) | 1995 | 1995 |
| ✓ | conc: version = trades | 12 | 12 |
| ✓ | conc: q[Yes] − q0 = Σ signed shares | 76.1681819904739 (±1e-7) | 76.1681819904739 |
| ✓ | conc: Σ positions[Yes] = q − q0 | 76.1681819904739 (±1e-7) | 76.1681819904739 |
| ✓ | conc: q[No] − q0 = Σ signed shares | 0 (±1e-7) | 0 |
| ✓ | conc: Σ positions[No] = q − q0 | 0 (±1e-7) | 0 |
| ✓ | conc: market account = Σ trade costs | 60 | 60 |
| ✓ | conc: Σ balances in the Jolly = 0 | 0 | 0 |
| ✓ | conc: every balance = Σ its ledger rows | 0 | 0 |
| ✓ | conc: no negative user balance | 0 | 0 |
| ✓ | conc: every ledger txn is a balanced pair | 0 | 0 |

### X03 — One member fires 6 parallel 30-token buys with 100 tokens (pass, 0.6 s)

Covers: `inv:double-spend`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | statuses ⊂ {200, 402, 409} | true | true |
| ✓ | at most ⌊100/30⌋ = 3 succeed | true | true |
| ✓ | balance = start − 30 × successes | 10 | 10 |
| ✓ | balance never negative | true | true |

### X04 — One member fires 5 parallel sells of 40% of a position (pass, 0.7 s)

Covers: `inv:oversell`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | setup buy | 200 | 200 |
| ✓ | statuses ⊂ {200, 400, 409} | true | true |
| ✓ | 1 or 2 sells succeed (3 would be 120% of the position) | true | true |
| ✓ | position = held − Σ sold | 4.03799227091724 (±1e-7) | 4.0379922709172 |
| ✓ | balance = start + Σ proceeds | 1991 | 1991 |
| ✓ | conc2: version = trades | 6 | 6 |
| ✓ | conc2: q[Yes] − q0 = Σ signed shares | 111.02277070405313 (±1e-7) | 111.022770704053 |
| ✓ | conc2: Σ positions[Yes] = q − q0 | 111.02277070405313 (±1e-7) | 111.022770704053 |
| ✓ | conc2: q[No] − q0 = Σ signed shares | 0 (±1e-7) | 0 |
| ✓ | conc2: Σ positions[No] = q − q0 | 0 (±1e-7) | 0 |
| ✓ | conc2: market account = Σ trade costs | 94 | 94 |
| ✓ | conc2: Σ balances in the Jolly = 0 | 0 | 0 |
| ✓ | conc2: every balance = Σ its ledger rows | 0 | 0 |
| ✓ | conc2: no negative user balance | 0 | 0 |
| ✓ | conc2: every ledger txn is a balanced pair | 0 | 0 |

### X05 — Mixed buy/sell storm on both outcomes, 9 members × 3 waves (pass, 2.0 s)

Covers: `inv:storm`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | wave 1: no 5xx | true | true |
| ✓ | wave 2: no 5xx | true | true |
| ✓ | wave 3: no 5xx | true | true |
| ✓ | no unexpected statuses | 0 | 0 |
| ✓ | conc after storm: version = trades | 25 | 25 |
| ✓ | conc after storm: q[Yes] − q0 = Σ signed shares | 98.04882558476736 (±1e-7) | 98.0488255847673 |
| ✓ | conc after storm: Σ positions[Yes] = q − q0 | 98.04882558476736 (±1e-7) | 98.0488255847673 |
| ✓ | conc after storm: q[No] − q0 = Σ signed shares | 118.9481279559064 (±1e-7) | 118.948127955906 |
| ✓ | conc after storm: Σ positions[No] = q − q0 | 118.9481279559064 (±1e-7) | 118.948127955906 |
| ✓ | conc after storm: market account = Σ trade costs | 110.64 | 110.64 |
| ✓ | conc after storm: Σ balances in the Jolly = 0 | 0 | 0 |
| ✓ | conc after storm: every balance = Σ its ledger rows | 0 | 0 |
| ✓ | conc after storm: no negative user balance | 0 | 0 |
| ✓ | conc after storm: every ledger txn is a balanced pair | 0 | 0 |

### X06 — Cent boundaries: 0.01 round trip, dust sell, share epsilon, exact-balance buy (pass, 1.9 s)

Covers: `lmsr:dust`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | buy 0.01: status | 200 | 200 |
| ✓ | sell it straight back: status | 200 | 200 |
| ✓ | sell it straight back: proceeds = 0.01 | 0.01 | 0.01 |
| ✓ | market q returns to start | [0,0] (±1e-9) | [-1.04083408558608e-17,0] |
| ✓ | buy 1: status | 200 | 200 |
| ✓ | sell 1e-6 shares: status (proceeds floor to 0) | 400 | 400 |
| ✓ | sell held + 1e-10: status | 200 | 200 |
| ✓ | sell held + 1e-10: sells exactly the holding | 1.96153372002835 (±1e-12) | 1.96153372002835 |
| ✓ | position is now 0 | 0 | 0 |
| ✓ | sell again with nothing held: status | 409 | 409 |
| ✓ | sell held + 1e-6: status | 409 | 409 |
| ✓ | position untouched by the refused sell | 1.96153372002835 | 1.96153372002835 |
| ✓ | exact-balance buy: status | 200 | 200 |
| ✓ | balance is exactly 0.00 | 0 | 0 |
| ✓ | buy 0.01 with 0.00: status | 402 | 402 |
| ✓ | buy balance + 0.01: status | 402 | 402 |
| ✓ | 402s leave version and q untouched | {"v":6,"q":[18.6128082487908,0]} | {"v":6,"q":[18.6128082487908,0]} |
| ✓ | 402 leaves the balance untouched | 1991.98 | 1991.98 |
| ✓ | sub-cent amount: status | 400 | 400 |
| ✓ | dust: version = trades | 6 | 6 |
| ✓ | dust: q[Yes] − q0 = Σ signed shares | 18.61280824879085 (±1e-7) | 18.6128082487908 |
| ✓ | dust: Σ positions[Yes] = q − q0 | 18.61280824879085 (±1e-7) | 18.6128082487908 |
| ✓ | dust: q[No] − q0 = Σ signed shares | 0 (±1e-7) | 0 |
| ✓ | dust: Σ positions[No] = q − q0 | 0 (±1e-7) | 0 |
| ✓ | dust: market account = Σ trade costs | 11 | 11 |
| ✓ | dust: Σ balances in the Jolly = 0 | 0 | 0 |
| ✓ | dust: every balance = Σ its ledger rows | 0 | 0 |
| ✓ | dust: no negative user balance | 0 | 0 |
| ✓ | dust: every ledger txn is a balanced pair | 0 | 0 |

### X07 — Saturation b=1: one 900-token buy takes NO to exactly 0, probe both sides, sell back across the curve (pass, 1.6 s)

Covers: `lmsr:saturation`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | b=1: u06 buy YES 900 from 0.50: no server error (got 200) | true | true |
| ✓ | b=1: u06 buy YES 900 from 0.50: finite positive tokens and shares | true | true |
| ✓ | b=1: u06 buy YES 900 from 0.50: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=1: u06 buy YES 900 from 0.50: version + 1 | 1 | 1 |
| ✓ | b=1: u06 buy YES 900 from 0.50: q moves only on the traded outcome, by the shares | [900.6931471805599,0] (±1e-7) | [900.69314718056,0] |
| ✓ | the 900-token buy is accepted | 200 | 200 |
| ✓ | prices are exactly [1, 0] | [1,0] | [1,0] |
| ✓ | b=1: u07 buy YES 1 at price 1: no server error (got 400) | true | true |
| ✓ | b=1: u07 buy YES 1 at price 1: rejection leaves version and q untouched | {"version":1,"q":[900.69314718056,0]} | {"version":1,"q":[900.69314718056,0]} |
| ✓ | b=1: u07 buy NO 0.01 at price 0: no server error (got 400) | true | true |
| ✓ | b=1: u07 buy NO 0.01 at price 0: rejection leaves version and q untouched | {"version":1,"q":[900.69314718056,0]} | {"version":1,"q":[900.69314718056,0]} |
| ✓ | b=1: u08 buy NO 1 at price 0: no server error (got 400) | true | true |
| ✓ | b=1: u08 buy NO 1 at price 0: rejection leaves version and q untouched | {"version":1,"q":[900.69314718056,0]} | {"version":1,"q":[900.69314718056,0]} |
| ✓ | b=1: u06 sell 1e-6 YES (dust at price 1): no server error (got 400) | true | true |
| ✓ | b=1: u06 sell 1e-6 YES (dust at price 1): rejection leaves version and q untouched | {"version":1,"q":[900.69314718056,0]} | {"version":1,"q":[900.69314718056,0]} |
| ✓ | b=1: u06 sell 50% of YES at price 1: no server error (got 200) | true | true |
| ✓ | b=1: u06 sell 50% of YES at price 1: finite positive tokens and shares | true | true |
| ✓ | b=1: u06 sell 50% of YES at price 1: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=1: u06 sell 50% of YES at price 1: version + 1 | 2 | 2 |
| ✓ | b=1: u06 sell 50% of YES at price 1: q moves only on the traded outcome, by the shares | [-450.34657359028,0] (±1e-7) | [-450.34657359028,0] |
| ✓ | b=1: u06 sell the rest of YES: no server error (got 200) | true | true |
| ✓ | b=1: u06 sell the rest of YES: finite positive tokens and shares | true | true |
| ✓ | b=1: u06 sell the rest of YES: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=1: u06 sell the rest of YES: version + 1 | 3 | 3 |
| ✓ | b=1: u06 sell the rest of YES: q moves only on the traded outcome, by the shares | [-450.34657359028,0] (±1e-7) | [-450.3465735902801,0] |
| ✓ | round trip across the whole curve returns the 900 stake, never more (got 899.99) | true | true |
| ✓ | prices return to 50/50 | [0.5,0.5] (±1e-9) | [0.4999999999999716,0.5000000000000284] |
| ✓ | sat b=1: version = trades | 3 | 3 |
| ✓ | sat b=1: q[Yes] − q0 = Σ signed shares | 0 (±1e-7) | -1.13686837721616e-13 |
| ✓ | sat b=1: Σ positions[Yes] = q − q0 | 0 (±1e-7) | 0 |
| ✓ | sat b=1: q[No] − q0 = Σ signed shares | 0 (±1e-7) | 0 |
| ✓ | sat b=1: Σ positions[No] = q − q0 | 0 (±1e-7) | 0 |
| ✓ | sat b=1: market account = Σ trade costs | 0.01 | 0.01 |
| ✓ | sat b=1: Σ balances in the Jolly = 0 | 0 | 0 |
| ✓ | sat b=1: every balance = Σ its ledger rows | 0 | 0 |
| ✓ | sat b=1: no negative user balance | 0 | 0 |
| ✓ | sat b=1: every ledger txn is a balanced pair | 0 | 0 |

### X08 — Saturation b=5: ramp to 1 − 1e-60, buy the near-impossible side, swing back (pass, 2.5 s)

Covers: `lmsr:saturation`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | b=5: u04 buy YES 25: no server error (got 200) | true | true |
| ✓ | b=5: u04 buy YES 25: finite positive tokens and shares | true | true |
| ✓ | b=5: u04 buy YES 25: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5: u04 buy YES 25: version + 1 | 1 | 1 |
| ✓ | b=5: u04 buy YES 25: q moves only on the traded outcome, by the shares | [28.4488625964548,0] (±1e-7) | [28.4488625964548,0] |
| ✓ | b=5: u05 buy YES 100: no server error (got 200) | true | true |
| ✓ | b=5: u05 buy YES 100: finite positive tokens and shares | true | true |
| ✓ | b=5: u05 buy YES 100: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5: u05 buy YES 100: version + 1 | 2 | 2 |
| ✓ | b=5: u05 buy YES 100: q moves only on the traded outcome, by the shares | [100.0168733063102,0] (±1e-7) | [100.0168733063102,0] |
| ✓ | b=5: u06 buy YES 700: no server error (got 200) | true | true |
| ✓ | b=5: u06 buy YES 700: finite positive tokens and shares | true | true |
| ✓ | b=5: u06 buy YES 700: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5: u06 buy YES 700: version + 1 | 3 | 3 |
| ✓ | b=5: u06 buy YES 700: q moves only on the traded outcome, by the shares | [700.0000000000347,0] (±1e-7) | [700.000000000035,0] |
| ✓ | b=5: u07 buy YES 1 at price ≈ 1: no server error (got 400) | true | true |
| ✓ | b=5: u07 buy YES 1 at price ≈ 1: rejection leaves version and q untouched | {"version":3,"q":[828.4657359028,0]} | {"version":3,"q":[828.4657359028,0]} |
| ✓ | b=5: u07 buy NO 0.01 at price ≈ 1e-61 (huge leverage): no server error (got 200) | true | true |
| ✓ | b=5: u07 buy NO 0.01 at price ≈ 1e-61 (huge leverage): finite positive tokens and shares | true | true |
| ✓ | b=5: u07 buy NO 0.01 at price ≈ 1e-61 (huge leverage): prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5: u07 buy NO 0.01 at price ≈ 1e-61 (huge leverage): version + 1 | 4 | 4 |
| ✓ | b=5: u07 buy NO 0.01 at price ≈ 1e-61 (huge leverage): q moves only on the traded outcome, by the shares | [0,797.3976962440224] (±1e-7) | [0,797.397696244022] |
| ✓ | b=5: u07 buy NO 5: no server error (got 200) | true | true |
| ✓ | b=5: u07 buy NO 5: finite positive tokens and shares | true | true |
| ✓ | b=5: u07 buy NO 5: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5: u07 buy NO 5: version + 1 | 5 | 5 |
| ✓ | b=5: u07 buy NO 5: q moves only on the traded outcome, by the shares | [0,33.79047450543736] (±1e-7) | [0,33.790474505438056] |
| ✓ | b=5: u04 sell 50% of YES: no server error (got 200) | true | true |
| ✓ | b=5: u04 sell 50% of YES: finite positive tokens and shares | true | true |
| ✓ | b=5: u04 sell 50% of YES: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5: u04 sell 50% of YES: version + 1 | 6 | 6 |
| ✓ | b=5: u04 sell 50% of YES: q moves only on the traded outcome, by the shares | [-14.2244312982274,0] (±1e-7) | [-14.224431298228069,0] |
| ✓ | b=5: u08 buy NO 1000 (swing the price to the other side): no server error (got 200) | true | true |
| ✓ | b=5: u08 buy NO 1000 (swing the price to the other side): finite positive tokens and shares | true | true |
| ✓ | b=5: u08 buy NO 1000 (swing the price to the other side): prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5: u08 buy NO 1000 (swing the price to the other side): version + 1 | 7 | 7 |
| ✓ | b=5: u08 buy NO 1000 (swing the price to the other side): q moves only on the traded outcome, by the shares | [0,1000.1658671871864] (±1e-7) | [0,1000.16586718719] |
| ✓ | b=5: u09 buy YES 1 at the flipped price: no server error (got 200) | true | true |
| ✓ | b=5: u09 buy YES 1 at the flipped price: finite positive tokens and shares | true | true |
| ✓ | b=5: u09 buy YES 1 at the flipped price: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5: u09 buy YES 1 at the flipped price: version + 1 | 8 | 8 |
| ✓ | b=5: u09 buy YES 1 at the flipped price: q moves only on the traded outcome, by the shares | [1009.5738743272254,0] (±1e-7) | [1009.5738743272279,0] |
| ✓ | b=5: u07 sell all NO: no server error (got 200) | true | true |
| ✓ | b=5: u07 sell all NO: finite positive tokens and shares | true | true |
| ✓ | b=5: u07 sell all NO: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5: u07 sell all NO: version + 1 | 9 | 9 |
| ✓ | b=5: u07 sell all NO: q moves only on the traded outcome, by the shares | [0,-831.18817074946] (±1e-7) | [0,-831.18817074946] |
| ✓ | sat b=5: version = trades | 9 | 9 |
| ✓ | sat b=5: q[Yes] − q0 = Σ signed shares | 1823.8151789318024 (±1e-7) | 1823.8151789318 |
| ✓ | sat b=5: Σ positions[Yes] = q − q0 | 1823.8151789318024 (±1e-7) | 1823.8151789318 |
| ✓ | sat b=5: q[No] − q0 = Σ signed shares | 1000.1658671871893 (±1e-7) | 1000.16586718719 |
| ✓ | sat b=5: Σ positions[No] = q − q0 | 1000.1658671871893 (±1e-7) | 1000.16586718719 |
| ✓ | sat b=5: market account = Σ trade costs | 1820.36 | 1820.36 |
| ✓ | sat b=5: Σ balances in the Jolly = 0 | 0 | 0 |
| ✓ | sat b=5: every balance = Σ its ledger rows | 0 | 0 |
| ✓ | sat b=5: no negative user balance | 0 | 0 |
| ✓ | sat b=5: every ledger txn is a balanced pair | 0 | 0 |

### X09 — Saturation, 3 outcomes b=5: Alpha → 1, trade Gamma/Beta/Alpha at the extremes (pass, 1.7 s)

Covers: `lmsr:saturation`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | b=5×3: u04 buy Alpha 700: no server error (got 200) | true | true |
| ✓ | b=5×3: u04 buy Alpha 700: finite positive tokens and shares | true | true |
| ✓ | b=5×3: u04 buy Alpha 700: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5×3: u04 buy Alpha 700: version + 1 | 1 | 1 |
| ✓ | b=5×3: u04 buy Alpha 700: q moves only on the traded outcome, by the shares | [705.4930614433406,0,0] (±1e-7) | [705.493061443341,0,0] |
| ✓ | b=5×3: u05 buy Gamma 1 at price ≈ 1e-60: no server error (got 200) | true | true |
| ✓ | b=5×3: u05 buy Gamma 1 at price ≈ 1e-60: finite positive tokens and shares | true | true |
| ✓ | b=5×3: u05 buy Gamma 1 at price ≈ 1e-60: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5×3: u05 buy Gamma 1 at price ≈ 1e-60: version + 1 | 2 | 2 |
| ✓ | b=5×3: u05 buy Gamma 1 at price ≈ 1e-60: q moves only on the traded outcome, by the shares | [0,0,697.9542024384886] (±1e-7) | [0,0,697.954202438489] |
| ✓ | b=5×3: u06 buy Beta 0.01: no server error (got 200) | true | true |
| ✓ | b=5×3: u06 buy Beta 0.01: finite positive tokens and shares | true | true |
| ✓ | b=5×3: u06 buy Beta 0.01: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5×3: u06 buy Beta 0.01: version + 1 | 3 | 3 |
| ✓ | b=5×3: u06 buy Beta 0.01: q moves only on the traded outcome, by the shares | [0,675.4250217845636,0] (±1e-7) | [0,675.425021784564,0] |
| ✓ | b=5×3: u07 buy Alpha 1 at price ≈ 1: no server error (got 200) | true | true |
| ✓ | b=5×3: u07 buy Alpha 1 at price ≈ 1: finite positive tokens and shares | true | true |
| ✓ | b=5×3: u07 buy Alpha 1 at price ≈ 1: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5×3: u07 buy Alpha 1 at price ≈ 1: version + 1 | 4 | 4 |
| ✓ | b=5×3: u07 buy Alpha 1 at price ≈ 1: q moves only on the traded outcome, by the shares | [1.198875681081961,0,0] (±1e-7) | [1.1988756810819723,0,0] |
| ✓ | b=5×3: u04 sell 10% of Alpha: no server error (got 200) | true | true |
| ✓ | b=5×3: u04 sell 10% of Alpha: finite positive tokens and shares | true | true |
| ✓ | b=5×3: u04 sell 10% of Alpha: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5×3: u04 sell 10% of Alpha: version + 1 | 5 | 5 |
| ✓ | b=5×3: u04 sell 10% of Alpha: q moves only on the traded outcome, by the shares | [-70.54930614433411,0,0] (±1e-7) | [-70.54930614433499,0,0] |
| ✓ | b=5×3: u05 sell all Gamma: no server error (got 200) | true | true |
| ✓ | b=5×3: u05 sell all Gamma: finite positive tokens and shares | true | true |
| ✓ | b=5×3: u05 sell all Gamma: prices finite, in [0,1], sum to 1 | true | true |
| ✓ | b=5×3: u05 sell all Gamma: version + 1 | 6 | 6 |
| ✓ | b=5×3: u05 sell all Gamma: q moves only on the traded outcome, by the shares | [0,0,-697.954202438489] (±1e-7) | [0,0,-697.9542024384895] |
| ✓ | sat 3-outcome: version = trades | 6 | 6 |
| ✓ | sat 3-outcome: q[Alpha] − q0 = Σ signed shares | 636.1426309800889 (±1e-7) | 636.142630980088 |
| ✓ | sat 3-outcome: Σ positions[Alpha] = q − q0 | 636.1426309800889 (±1e-7) | 636.142630980088 |
| ✓ | sat 3-outcome: q[Beta] − q0 = Σ signed shares | 675.425021784564 (±1e-7) | 675.425021784564 |
| ✓ | sat 3-outcome: Σ positions[Beta] = q − q0 | 675.425021784564 (±1e-7) | 675.425021784564 |
| ✓ | sat 3-outcome: q[Gamma] − q0 = Σ signed shares | 0 (±1e-7) | -4.54747350886464e-13 |
| ✓ | sat 3-outcome: Σ positions[Gamma] = q − q0 | 0 (±1e-7) | 0 |
| ✓ | sat 3-outcome: market account = Σ trade costs | 669.94 | 669.94 |
| ✓ | sat 3-outcome: Σ balances in the Jolly = 0 | 0 | 0 |
| ✓ | sat 3-outcome: every balance = Σ its ledger rows | 0 | 0 |
| ✓ | sat 3-outcome: no negative user balance | 0 | 0 |
| ✓ | sat 3-outcome: every ledger txn is a balanced pair | 0 | 0 |

### X10 — Resolve four and cancel two of the stressed markets (pass, 4.2 s)

Covers: `settle:saturated`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | sat b=1: resolve succeeds | null | null |
| ✓ | sat b=1: u01 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=1: u02 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=1: u03 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=1: u04 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=1: u05 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=1: u06 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=1: u07 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=1: u08 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=1: u09 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=1: u10 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=1: status | "resolved" | "resolved" |
| ✓ | sat b=1: no open positions | 0 | 0 |
| ✓ | sat b=1: treasury absorbs the remainder (cash − paid out) | 0.01 (±0.005) | 0.01 |
| ✓ | sat b=1: market-maker loss -0.01 ≤ subsidy bound 0.7 | true | true |
| ✓ | sat b=1: version = trades + 1 | 4 | 4 |
| ✓ | sat b=1: q[Yes] − q0 = Σ signed shares | 0 (±1e-7) | -1.13686837721616e-13 |
| ✓ | sat b=1: q[No] − q0 = Σ signed shares | 0 (±1e-7) | 0 |
| ✓ | sat b=1: market account swept to 0 | 0 | 0 |
| ✓ | sat b=1: Σ balances in the Jolly = 0 | 0 | 0 |
| ✓ | sat b=1: every balance = Σ its ledger rows | 0 | 0 |
| ✓ | sat b=1: no negative user balance | 0 | 0 |
| ✓ | sat b=1: every ledger txn is a balanced pair | 0 | 0 |
| ✓ | sat b=5: resolve succeeds | null | null |
| ✓ | sat b=5: u01 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=5: u02 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=5: u03 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=5: u04 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=5: u05 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=5: u06 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=5: u07 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=5: u08 balance change = round(shares, 2) | 1000.17 (±0.005) | 1000.17 |
| ✓ | sat b=5: u09 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=5: u10 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | sat b=5: status | "resolved" | "resolved" |
| ✓ | sat b=5: no open positions | 0 | 0 |
| ✓ | sat b=5: treasury absorbs the remainder (cash − paid out) | 820.19 (±0.005) | 820.19 |
| ✓ | sat b=5: market-maker loss -820.19 ≤ subsidy bound 3.48 | true | true |
| ✓ | sat b=5: version = trades + 1 | 10 | 10 |
| ✓ | sat b=5: q[Yes] − q0 = Σ signed shares | 1823.8151789318024 (±1e-7) | 1823.8151789318 |
| ✓ | sat b=5: q[No] − q0 = Σ signed shares | 1000.1658671871893 (±1e-7) | 1000.16586718719 |
| ✓ | sat b=5: market account swept to 0 | 0 | 0 |
| ✓ | sat b=5: Σ balances in the Jolly = 0 | 0 | 0 |
| ✓ | sat b=5: every balance = Σ its ledger rows | 0 | 0 |
| ✓ | sat b=5: no negative user balance | 0 | 0 |
| ✓ | sat b=5: every ledger txn is a balanced pair | 0 | 0 |
| ✓ | conc: resolve succeeds | null | null |
| ✓ | conc: u01 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | conc: u02 balance change = round(shares, 2) | 6.28 (±0.005) | 6.28 |
| ✓ | conc: u03 balance change = round(shares, 2) | 5.33 (±0.005) | 5.33 |
| ✓ | conc: u04 balance change = round(shares, 2) | 10.12 (±0.005) | 10.12 |
| ✓ | conc: u05 balance change = round(shares, 2) | 49.41 (±0.005) | 49.41 |
| ✓ | conc: u06 balance change = round(shares, 2) | 3.37 (±0.005) | 3.37 |
| ✓ | conc: u07 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | conc: u08 balance change = round(shares, 2) | 5.83 (±0.005) | 5.83 |
| ✓ | conc: u09 balance change = round(shares, 2) | 11.06 (±0.005) | 11.06 |
| ✓ | conc: u10 balance change = round(shares, 2) | 6.66 (±0.005) | 6.66 |
| ✓ | conc: status | "resolved" | "resolved" |
| ✓ | conc: no open positions | 0 | 0 |
| ✓ | conc: treasury absorbs the remainder (cash − paid out) | 12.58 (±0.005) | 12.58 |
| ✓ | conc: market-maker loss -12.58 ≤ subsidy bound 17.37 | true | true |
| ✓ | conc: version = trades + 1 | 26 | 26 |
| ✓ | conc: q[Yes] − q0 = Σ signed shares | 98.04882558476736 (±1e-7) | 98.0488255847673 |
| ✓ | conc: q[No] − q0 = Σ signed shares | 118.9481279559064 (±1e-7) | 118.948127955906 |
| ✓ | conc: market account swept to 0 | 0 | 0 |
| ✓ | conc: Σ balances in the Jolly = 0 | 0 | 0 |
| ✓ | conc: every balance = Σ its ledger rows | 0 | 0 |
| ✓ | conc: no negative user balance | 0 | 0 |
| ✓ | conc: every ledger txn is a balanced pair | 0 | 0 |
| ✓ | dust: resolve succeeds | null | null |
| ✓ | dust: u01 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | dust: u02 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | dust: u03 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | dust: u04 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | dust: u05 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | dust: u06 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | dust: u07 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | dust: u08 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | dust: u09 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | dust: u10 balance change = round(shares, 2) | 0 (±0.005) | 0 |
| ✓ | dust: status | "resolved" | "resolved" |
| ✓ | dust: no open positions | 0 | 0 |
| ✓ | dust: treasury absorbs the remainder (cash − paid out) | 11 (±0.005) | 11 |
| ✓ | dust: market-maker loss -11 ≤ subsidy bound 17.33 | true | true |
| ✓ | dust: version = trades + 1 | 7 | 7 |
| ✓ | dust: q[Yes] − q0 = Σ signed shares | 18.61280824879085 (±1e-7) | 18.6128082487908 |
| ✓ | dust: q[No] − q0 = Σ signed shares | 0 (±1e-7) | 0 |
| ✓ | dust: market account swept to 0 | 0 | 0 |
| ✓ | dust: Σ balances in the Jolly = 0 | 0 | 0 |
| ✓ | dust: every balance = Σ its ledger rows | 0 | 0 |
| ✓ | dust: no negative user balance | 0 | 0 |
| ✓ | dust: every ledger txn is a balanced pair | 0 | 0 |
| ✓ | sat 3-outcome: cancel succeeds | null | null |
| ✓ | sat 3-outcome: u01 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | sat 3-outcome: u02 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | sat 3-outcome: u03 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | sat 3-outcome: u04 balance change = max(0, net cost) | 690.51 (±0.005) | 690.51 |
| ✓ | sat 3-outcome: u05 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | sat 3-outcome: u06 balance change = max(0, net cost) | 0.01 (±0.005) | 0.01 |
| ✓ | sat 3-outcome: u07 balance change = max(0, net cost) | 1 (±0.005) | 1 |
| ✓ | sat 3-outcome: u08 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | sat 3-outcome: u09 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | sat 3-outcome: u10 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | sat 3-outcome: status | "cancelled" | "cancelled" |
| ✓ | sat 3-outcome: no open positions | 0 | 0 |
| ✓ | sat 3-outcome: treasury absorbs the remainder (cash − paid out) | -21.58 (±0.005) | -21.58 |
| ✓ | sat 3-outcome: version = trades + 1 | 7 | 7 |
| ✓ | sat 3-outcome: q[Alpha] − q0 = Σ signed shares | 636.1426309800889 (±1e-7) | 636.142630980088 |
| ✓ | sat 3-outcome: q[Beta] − q0 = Σ signed shares | 675.425021784564 (±1e-7) | 675.425021784564 |
| ✓ | sat 3-outcome: q[Gamma] − q0 = Σ signed shares | 0 (±1e-7) | -4.54747350886464e-13 |
| ✓ | sat 3-outcome: market account swept to 0 | 0 | 0 |
| ✓ | sat 3-outcome: Σ balances in the Jolly = 0 | 0 | 0 |
| ✓ | sat 3-outcome: every balance = Σ its ledger rows | 0 | 0 |
| ✓ | sat 3-outcome: no negative user balance | 0 | 0 |
| ✓ | sat 3-outcome: every ledger txn is a balanced pair | 0 | 0 |
| ✓ | conc2: cancel succeeds | null | null |
| ✓ | conc2: u01 balance change = max(0, net cost) | 90 (±0.005) | 90 |
| ✓ | conc2: u02 balance change = max(0, net cost) | 4 (±0.005) | 4 |
| ✓ | conc2: u03 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | conc2: u04 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | conc2: u05 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | conc2: u06 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | conc2: u07 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | conc2: u08 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | conc2: u09 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | conc2: u10 balance change = max(0, net cost) | 0 (±0.005) | 0 |
| ✓ | conc2: status | "cancelled" | "cancelled" |
| ✓ | conc2: no open positions | 0 | 0 |
| ✓ | conc2: treasury absorbs the remainder (cash − paid out) | 0 (±0.005) | 0 |
| ✓ | conc2: version = trades + 1 | 7 | 7 |
| ✓ | conc2: q[Yes] − q0 = Σ signed shares | 111.02277070405313 (±1e-7) | 111.022770704053 |
| ✓ | conc2: q[No] − q0 = Σ signed shares | 0 (±1e-7) | 0 |
| ✓ | conc2: market account swept to 0 | 0 | 0 |
| ✓ | conc2: Σ balances in the Jolly = 0 | 0 | 0 |
| ✓ | conc2: every balance = Σ its ledger rows | 0 | 0 |
| ✓ | conc2: no negative user balance | 0 | 0 |
| ✓ | conc2: every ledger txn is a balanced pair | 0 | 0 |

### X11 — Final money invariants across the whole Jolly (pass, 0.1 s)

Covers: `inv:storm`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | final: Σ balances in the Jolly = 0 | 0 | 0 |
| ✓ | final: every balance = Σ its ledger rows | 0 | 0 |
| ✓ | final: no negative user balance | 0 | 0 |
| ✓ | final: every ledger txn is a balanced pair | 0 | 0 |
| ✓ | no open positions anywhere | 0 | 0 |
| ✓ | every market account is 0 | 0 | 0 |

### X12 — Cleanup: purge synthetic Jolly and users (pass, 0.2 s)

Covers: `ops:cleanup`

| | Check | Expected | Actual |
|---|---|---|---|
| ✓ | cleanup errors | [] | [] |
| ✓ | synthetic Jolly purged | 1 | 1 |
| ✓ | synthetic users purged | 10 | 10 |

### X13 — Artifact audit (read-only SQL): zero rows for the run (pass, 0.3 s)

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

