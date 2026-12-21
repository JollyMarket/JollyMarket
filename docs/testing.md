# Testing strategy

Every code path sits in one of three buckets. The bucket decides whether a test is required to merge.

## Rubric

Score the code path on four questions. Any **yes** on (1) or (2) → *test-critical*. Otherwise two or more **yes** → *test-preferred*. Otherwise *test-optional*.

1. **Money or invariants** — can a bug create, destroy, or misroute tokens, or break conservation / ledger pairing?
2. **Authorization** — can a bug let a user read or mutate another tenant's (Jolly's) data, or act beyond their role?
3. **Branching logic** — does it contain non-trivial conditionals, parsing, or state transitions?
4. **Cheap to isolate** — can it be exercised without a browser, network, or heavy fixtures?

| Bucket | Requirement | Examples |
|---|---|---|
| **Test-critical** | Must be tested before merge. Pricing math, trade planning, evidence checks and agent-key parsing: 100% line/branch/function coverage enforced by Vitest thresholds. | `lmsr.ts`, `trade-plan.ts`, `evidence.ts`, `agent-auth.ts`, `apply_trade`, `resolve_market`, `cancel_market`, `agent_*` RPCs, RLS policies, invite acceptance, role checks |
| **Test-preferred** | Test when the cost is proportionate; otherwise justify in the PR. | `board.ts` reducer/selectors, `standings.ts` (ranking, replay, movement, calls), `format.ts`, `errors.ts`, `safe-next.ts`, `track_event` allow-list parity, `tokensBucket` |
| **Test-optional** | Covered by browser verification screenshots; no unit test expected. | presentational components, layout, marketing copy, styling |

## Layers

| Layer | Tool | Runs in |
|---|---|---|
| Unit (TS) | Vitest + v8 coverage | `npm run test:coverage`, CI `quality` job |
| Database (SQL, RLS, RPCs) | Vitest + `pg` against a throwaway Postgres with a Supabase auth stub | `npm run test:db` (local: `mise exec postgres@17 -- npm run test:db`), CI `db` job |
| Edge Function types | `deno check` | `npm run check:functions`, CI `quality` job |
| UI verification | Playwright screenshots | per PR, saved to `verifications/<PR>/` |
| Docs diagrams | `npm run docs:check` renders every mermaid block with the mermaid package in headless Chromium | CI `docs` job |
| Migration hygiene | `npm run check:migrations`: unique versions; on PRs, new versions sort after main's and existing migrations are unchanged | CI `migrations` job |
| Production drift | `npm run check:drift`: production (read-only) vs a fresh migration build — unapplied migrations, functions, grants, RLS, policies, triggers, realtime | CI `drift` job after each deploy; daily `drift.yml` |
| Synthetic end-to-end | Playwright drives the real UI against the production project with clearly-labelled synthetic data; verifies pricing/ledger/standings algorithms step by step, purges everything, then audits for leftovers. Not in CI (prod-mutating) — run on demand: `docs/e2e.md`. | `e2e/`, `npm run e2e:synthetic`; latest report committed at `e2e/reports/latest.md` |
| Synthetic liquidity and stress | API-level runs against the production project (no browser): the same trade script at b = 5/25/100/400, then parallel buys/sells, a double-spend attempt, a mixed storm, cent boundaries, prices saturated to 0/1, and settlement of the stressed markets — every result checked against `lmsr.ts` replays and read-only SQL, then purged and audited. Not in CI (prod-mutating): `docs/e2e.md#liquidity-and-stress-runs`. | `npm run e2e:b-sweep`, `npm run e2e:stress`; reports at `e2e/reports/latest-b-sweep.md`, `latest-stress.md` |

Production data is never used by automated tests.
