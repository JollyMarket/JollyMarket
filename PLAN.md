# JollyMarket — Plan & Decision Log

Living document. Tracks architecture decisions (ADRs) and implementation status from inception to end of life.
Requirements baseline: [PRD.md](PRD.md) (immutable). When a decision here diverges from the PRD, the ADR says why.

## Status

| # | Section | Branch | Status |
|---|---|---|---|
| 0 | Repo bootstrap, PRD | `main` | done |
| 1 | Scaffold: Next.js, tooling, CI, docs skeleton, Vercel | `feat/scaffold` | in progress |
| 2 | LMSR math library (100% coverage) + pricing doc | `feat/lmsr` | planned |
| 3 | Database: schema, RLS, RPCs, SQL tests, data-model doc | `feat/db` | planned |
| 4 | Brand, auth (email+password, magic link), marketing site, email templates | `feat/brand-auth` | planned |
| 5 | Jolly app: market grid, market modal, trade Edge Function, realtime, invites | `feat/app` | planned |
| 6 | Market makers, market creation, resolution with evidence | `feat/market-making` | planned |
| 7 | Analytics: Vercel page views + Supabase `track()` + event catalog | `feat/analytics` | planned |

## Architecture decisions

### ADR-001 — Per-Jolly economy (diverges from PRD §2/§3)
PRD models one Account per User and one global treasury, but users join many Jollies. Owner chose isolation:
- Each **membership** owns one `kind='user'` account seeded with the Jolly's starting balance (100).
- Each **Jolly** owns exactly one `kind='treasury'` account. Each market owns one `kind='market'` account.
- Conservation is per Jolly: `Σ balance(accounts in jolly) = starting_balance × members`.
- `accounts.jolly_id` scopes every account; `is_treasury` is expressed as `kind='treasury'` with a partial unique index per Jolly.

### ADR-002 — Settlement option (b): sweep market accounts to the treasury
At resolution or cancellation, after payouts/refunds, the market account's remaining balance (positive or negative) is transferred to the Jolly treasury with paired `sweep` ledger entries, so every closed market account ends at exactly 0. Ledger types: `trade | payout | refund | sweep`.

### ADR-003 — One LMSR implementation, in TypeScript
The math lives in `supabase/functions/_shared/lmsr.ts` (pure TS, no runtime deps). The web app imports it through the `@shared/*` alias for quotes; the `trade` Edge Function (Deno) imports it for execution. The database never re-derives prices. A PL/pgSQL RPC applies the computed trade atomically under a row lock with an optimistic `markets.version` check; the Edge Function retries on conflict. Rationale: single source of truth, 100% coverage measurable with Vitest.

### ADR-004 — Next.js 16 App Router, Cache Components off
The authenticated app is per-user and realtime; a prerendered shell adds Suspense plumbing for little gain. Marketing pages are static anyway. Revisit if marketing pages grow dynamic data.

### ADR-005 — Token precision and rounding
- Balances, costs, payouts: `numeric(14,2)` (0.01 token).
- Shares and `q`: `double precision`, never rounded (PRD §7 "keep q exact").
- Buys are specified as a token amount; shares are solved in closed form, so the user pays exactly the amount entered.
- Sells are specified in shares; proceeds are floored to 0.01 so rounding never favors the trader.
- Payouts are `round(shares, 2)` per winning position.

### ADR-006 — Cancelled markets refund net cost
Each user receives `max(0, Σ buy cost − Σ sell proceeds)` for that market from the market account; then the market account is swept (ADR-002). No clawback.

### ADR-007 — Auth: email + password and magic link
No email verification (`mailer_autoconfirm`). Social providers are wired in config but disabled until OAuth credentials exist. Branded email through Resend SMTP once `RESEND_API_KEY` is supplied.

### ADR-008 — Environments share the production Supabase project
Dev, preview and prod all use the production project. Schema migrations are applied on merge (owner blanket authorization). Browser verification uses a clearly-labelled test Jolly (`[TEST] …`) and `test+*@jollymarket.fyi` users only.

### ADR-009 — Analytics split
Vercel Web Analytics (Hobby) for page views; product events through `track()` → `analytics_events` table in Supabase. Catalog in `docs/analytics.md`.

## Open items
- OAuth credentials (Google, GitHub, Apple, Microsoft) — owner.
- `RESEND_API_KEY` + DNS records for `jollymarket.fyi` (Porkbun) — owner.
- Apex/`www` DNS at Porkbun pointing at Vercel — owner.
