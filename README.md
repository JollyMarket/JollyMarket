# JollyMarket

Private prediction markets for friends. Create a **Jolly** — an invite-only space — and ask binary questions your group can bet fictitious tokens on. Prices come from an LMSR automated market maker, so there's always someone to trade with.

Live at **https://jollymarket.fyi**.

## How it works

- Anyone can sign up (email + password, or a magic link) and create a Jolly; others join only with an invite link.
- Every member of a Jolly starts with 100 tokens for that Jolly. No top-ups — spend wisely.
- Market makers (the Jolly creator, plus anyone they appoint) create markets.
- Buying YES moves the YES price up; prices are probabilities.
- The Jolly creator or the market's author resolves it with a markdown write-up and timestamped, fingerprinted evidence. Winning shares pay 1 token each; ambiguous markets can be cancelled with refunds.

## Stack

Next.js 16 on Vercel · Supabase (Postgres, Auth, Realtime, Edge Functions, Storage) · Tailwind CSS 4 · Vitest.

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
| `npm run test:coverage` | Unit tests; pricing math must stay at 100% coverage |

All environments point at the production Supabase project — read [AGENTS.md](AGENTS.md) before touching data.

## Docs

[PRD](PRD.md) · [Plan & decisions](PLAN.md) · [Architecture](docs/architecture.md) · [Brand](docs/brand.md) · [Analytics](docs/analytics.md) · [Testing](docs/testing.md)
