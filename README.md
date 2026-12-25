# JollyMarket

Private prediction markets for friends. Create a **Jolly** — an invite-only space — and ask binary questions your group can bet fictitious tokens on. Prices come from an LMSR automated market maker, so there's always someone to trade with.

Live at **https://jollymarket.fyi**.

## How it works

- Anyone can sign up (email + password, or a magic link) and create a Jolly; others join only with an invite link.
- Every member of a Jolly starts with 100 tokens for that Jolly. No top-ups — spend wisely.
- Market makers (the Jolly creator, plus anyone they appoint) create markets.
- Buying YES moves the YES price up; prices are probabilities.
- Standings rank everyone by net worth (cash + open positions at current prices) — in the header, on the board, after your trades, and on a full Standings page with daily/weekly movers.
- The Jolly creator, or the market's author if allowed to resolve, resolves it with a markdown write-up and timestamped, fingerprinted evidence. Winning shares pay 1 token each; ambiguous markets can be cancelled with refunds.

## Agent resolution (MCP)

Whoever can resolve a market can also have an AI agent do it. JollyMarket runs a remote MCP server (the `mcp` Edge Function) that lets an agent research a question, attach evidence and settle it. Create an agent key on the Jolly's Members page, which shows the command to connect your MCP client. Keys work in one Jolly only, expire within 90 days and can be revoked. Resolution pays out immediately and can't be undone.

Setup and call flow: [docs/flows.md](docs/flows.md#agent-resolution-mcp). Design and auth: ADR-022 in [PLAN.md](PLAN.md).

## Stack

Next.js 16 on Vercel · Supabase (Postgres + PL/pgSQL, Auth, Realtime, Edge Functions, Storage) · Tailwind CSS 4 · Vitest · Vercel Web Analytics.

## Deploy

- **Web**: Vercel builds every push; `main` deploys to production, branches get preview URLs.
- **Database and Edge Functions**: CI's `deploy` job runs on every push to `main` after the checks pass. It runs `supabase db push` and then deploys each function in `supabase/functions/`. The drift check then confirms production matches the migrations; it also runs daily (`.github/workflows/drift.yml`). Needs repo secrets `SUPABASE_DB_PASSWORD` and `SUPABASE_ACCESS_TOKEN`.
- **Auth settings**: `supabase config push` (templates stay disabled until SMTP is configured — see PLAN.md open items).

## Develop

```bash
npm install
cp .env.example .env.local   # fill in the Supabase URL and publishable key
npm run dev
```

| Command | Purpose |
|---|---|
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |
| `npm run test:coverage` | Unit tests; `lmsr.ts` and `trade-plan.ts` must stay at 100% coverage |
| `npm run test:db` | Migrations, RLS and RPCs on a throwaway Postgres (`mise exec postgres@17 -- npm run test:db` locally; CI uses a service container) |
| `npm run check:functions` | `deno check` the Edge Functions |
| `npm run check:migrations` | Migration names and unique versions; with `BASE_REF=origin/main`, new migrations must sort after main's and existing ones must not change |
| `npm run check:drift` | Compare production (`PROD_DATABASE_URL`, read-only) with a fresh migration build on `DATABASE_URL`: unapplied migrations, functions, grants, RLS, policies, triggers, realtime |

All environments point at the production Supabase project — read [AGENTS.md](AGENTS.md) before touching data.

## Docs

[PRD](PRD.md) · [Plan & decisions](PLAN.md) · [Architecture](docs/architecture.md) · [Flows](docs/flows.md) · [Data model](docs/data-model.md) · [Pricing](docs/pricing.md) · [Brand](docs/brand.md) · [Analytics](docs/analytics.md) · [Testing](docs/testing.md) · [About session data](docs/about-sessions.md) · [Verification screenshots](verifications/)
