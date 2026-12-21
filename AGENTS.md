# AGENTS.md

Anchor for implementing agents. Keep under 250 lines. Product spec: `PRD.md` (immutable). Decisions: `PLAN.md` (append ADRs, update status table).

## Hard rules

- **Production data.** Dev, preview and prod all point at the production Supabase project. Read-only queries are fine. Never insert/update/delete production rows without the owner's explicit authorization, except the clearly-labelled test tenant (`[TEST]` Jolly, `test+*@jollymarket.fyi` users) used for browser verification. Schema migrations: blanket-authorized, applied when their PR merges.
- **Secrets** live in `.env` (gitignored). Never commit, print, or paste them. Missing credential → tell the owner.
- **Money path.** Every token movement is a pair of `ledger_entries` rows inside one PL/pgSQL transaction. Never update `accounts.balance` anywhere else.
- **Pricing math** lives only in `supabase/functions/_shared/lmsr.ts`. 100% coverage is enforced; don't duplicate formulas in SQL or components.
- **Prices are derived** from `outcomes.q` at read time; never store a price.
- **Design tokens** live only in `src/app/tokens.css` (ADR-023); `npm run check:tokens` enforces it. Green and red are data colors (prices, bars, deltas, Yes/No), never decoration. Reuse `src/components/ui.tsx` and check `/design` before adding a style.
- **Analytics**: new product events go in `src/lib/analytics-catalog.ts` + a migration extending `track_event`'s allow-list + `docs/analytics.md`. No PII or user content in props.

## Layout

```
src/app/                 Next.js routes (App Router)
src/lib/                 client/server helpers (supabase clients, analytics, formatting)
src/proxy.ts             session refresh (Next 16 renamed middleware → proxy)
supabase/migrations/     SQL migrations (schema, RLS, RPCs)
supabase/functions/      Edge Functions (Deno); _shared/ is pure TS imported by both Deno and Next
supabase/tests/          DB tests (Vitest + pg) with an auth stub
docs/                    architecture, flows, data model, pricing, analytics catalog, testing rubric
verifications/<PR>/      browser-verification screenshots per PR
```

## Commands

```bash
npm run lint && npm run typecheck && npm run test:coverage
```

## Workflow

Feature branch → PR (`gh pr create`) → CI + Vercel preview green → adversarial review comment → address → browser verification screenshots in `verifications/<PR>/` → squash merge.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
