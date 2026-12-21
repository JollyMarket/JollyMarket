# JollyMarket — Plan & Decision Log

Living document. Tracks architecture decisions (ADRs) and implementation status from inception to end of life.
Requirements baseline: [PRD.md](PRD.md) (immutable). When a decision here diverges from the PRD, the ADR says why.

## Status

| # | Section | Branch | Status |
|---|---|---|---|
| 0 | Repo bootstrap, PRD | `main` | done |
| 1 | Scaffold: Next.js, tooling, CI, docs skeleton, Vercel | `feat/scaffold` | done (#1) |
| 2 | LMSR math library (100% coverage) + pricing doc | `feat/lmsr` | done (#2) |
| 3 | Database: schema, RLS, RPCs, SQL tests, data-model doc | `feat/db` | done (#3) |
| 4 | Brand, auth (email+password, magic link), marketing site, email templates | `feat/brand-auth` | done (#4) |
| 5 | Jolly app: market grid, market modal, trade Edge Function, realtime, invites | `feat/app` | done (#5) |
| 6 | Market makers, market creation, resolution with evidence | `feat/market-making` | done (#6) |
| 7 | Analytics: Vercel page views + Supabase `track()` + event catalog | `feat/analytics` | done (#7) |
| 8 | Docs sync | `docs/readme-sync` | done (#8) |
| 9 | Mermaid fix + diagram render check in CI | `fix/mermaid-flows` | done (#9) |
| 10 | Feature: Standings | `feat/standings` | in review |
| 11 | Synthetic end-to-end correctness suite (against prod) | `feat/e2e-synthetic` | done (#11); first run 712/716 checks, bug it found fixed in #12 |
| 12 | Branded email via Resend SMTP | `chore/email-resend` | blocked: nameservers + Resend admin key |
| 13 | Liquidity (b) sweep + concurrency/saturation stress runs (against prod) | `test/liquidity-and-stress` | done (#16); b-sweep 421/421, stress 390/390 checks, observations in docs/e2e.md |
| 14 | CI/CD for migrations + Edge Functions, drift check (ADR-021) | `ci/deploy-migrations` | in review; needs `SUPABASE_DB_PASSWORD` + `SUPABASE_ACCESS_TOKEN` repo secrets |
| 15 | Agent resolution over MCP, backend: grant flag, agent keys, `agent_*` RPCs, `mcp` Edge Function (ADR-022) | `feat/agent-resolution-backend` | in review |
| 16 | Agent resolution over MCP, web UI: "can resolve" grants, agent keys panel, provenance | `feat/agent-resolution-ui` | after #15 is deployed |
| 17 | Design refresh A: tokens, brand/data color split, components, `/design` (ADR-023) | `ui/design-foundations` | in review (#28) |
| 18 | Design refresh B: new home page, animated sample market, landing reachable when signed in | `ui/home-refresh` | in review (#30) |
| 19 | Design refresh C: About as build write-up, auth polish, invite previews, mobile | `ui/supporting-pages` | in review |
| 20 | Design refresh E: signed-in app audit and pass | `ui/app-pass` | in review (#32); findings in docs/app-audit.md |

## Feature: Standings

**Why.** The fun of a Jolly is beating your friends. Balances alone hide it: cash drops when you buy, so the person with the best calls can look like they're losing. Standings make "who's winning" explicit, everywhere it matters, without adding a second economy.

**Metric.** Net worth = cash + open positions marked to the current LMSR price. Rank = competition ranking by net worth (ties to the cent share a rank). Return = net worth ÷ starting balance − 1. Settled markets count only through cash (payouts and refunds are in the ledger).

**Surfaces.**

| Where | What | Why |
|---|---|---|
| `/j/[id]/standings` (nav: Standings) | Your card (rank, return, gap to the next rank or lead over #2, movement, 2-week sparkline); podium for the top 3; full table with movement (24h / 7d toggle), net worth, return, cash, in play, calls (right/total on resolved markets), trend | The first-class view: the scoreboard and the reasons behind it |
| Header (every Jolly page) | `#2/7` chip next to the balance, linking to Standings; gold when you lead | Constant, low-key awareness |
| Board sidebar | Live top 8 (+ you if lower) with 24h movement, link to full standings | Rank context where trading happens |
| After your own trade | Toast "▲ You climbed to #2 of 7" / "▼ You slipped to …" when that trade moved your rank | Immediate feedback that ties trading to the competition |
| Market modal | "Who's holding" per outcome (top 5); resolved markets show "Paid out: …" | Social stakes per question, and who won each one |
| `/app` Jolly cards | "#2 of 7" per Jolly | Cross-Jolly glance |
| Landing + OG image | "Bragging rights, settled." section with a sample standings card (names blurred); OG card shows a standings table | Sells the competitive hook |

**Non-goals (for now).** Badges, streaks, notifications, historical snapshots table (history replays the ledger and trade tape; ADR-019).

**Success signals.** `standings_viewed` per active member per week; share of sessions that open Standings; `rank_toast_shown` up/down mix; trades per member in Jollies with ≥3 members before vs after launch.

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
Vercel Web Analytics (Hobby) for page views; product events through a typed `track()` → `track_event` RPC (SECURITY DEFINER, allow-listed names, `user_id` from the session, per-browser `anon_id` for funnels) → `analytics_events` (no client read access). Catalog and funnel SQL in `docs/analytics.md`; a DB test keeps the SQL allow-list and the TS catalog identical.

### ADR-010 — `markets.b` materialized at creation (diverges from PRD §2)
PRD allows `Market.b = NULL → DEFAULT_B`. If the default ever changed, NULL markets would silently change `b` mid-life, breaking path independence (PRD §6). `create_market` copies `jollies.default_b` (25, equal to `DEFAULT_B` in lmsr.ts — asserted by a DB test) into `markets.b NOT NULL`.

### ADR-011 — Treasury funds starting balances through the ledger
Starting balances are a `grant` transfer treasury → user on join, so every balance is explained by ledger entries and the per-Jolly sum of balances is always exactly 0. The treasury's negative balance is the "mint" (PRD §4). Ledger types: `grant | trade | payout | refund | sweep`.

### ADR-012 — Writes only through SECURITY DEFINER RPCs
Clients get `SELECT` under RLS and nothing else (except editing their own profile's `username`/`display_name`). All mutations are PL/pgSQL functions with `search_path = ''`, explicit grants, and custom SQLSTATEs (`JM4xx`/`JM500`). `apply_trade` is `service_role`-only.

### ADR-013 — DB tests against a stubbed Supabase
`supabase/tests/bootstrap.sql` stubs `auth.users`, `auth.uid()`, roles, `storage.*` and the realtime publication; migrations then run on a throwaway Postgres (local temp cluster or the CI service container). Faster and Docker-free versus `supabase start`; the stub mirrors only the contracts the migrations use.

### ADR-014 — Session handling: `@supabase/ssr` cookies, `proxy.ts` gate, `getClaims()`
`src/proxy.ts` (Next 16's renamed middleware) refreshes the session cookie on every request, redirects signed-out users away from `/app` and `/j/*`, and sends signed-in users from `/`, `/login`, `/signup` to `next` or `/app`. Identity on the server comes from `auth.getClaims()` (JWT verified against the project's signing keys). Every `next` parameter passes through `safeNext()` (open-redirect guard, unit-tested). Magic links and password resets use the PKCE `{{ .ConfirmationURL }}` → `/auth/callback?code=…` flow.

### ADR-015 — Board state: server snapshot + Realtime reducer
`/j/[id]` loads markets, outcomes, members, positions, resolutions and the latest 1000 trades server-side (RLS), then a client reducer (`src/lib/board.ts`, unit-tested) applies `postgres_changes` from one channel per Jolly (`jolly_id=eq.<id>`). Volume, charts (`priceHistory` replay), activity and the leaderboard's mark-to-market net worth are all derived client-side from that state. After the user's own trade the modal also refetches the market's rows in case Realtime lags. Toy scale makes the whole-Jolly trade tape cheap; revisit past ~1000 trades per Jolly.

### ADR-016 — Trade Edge Function contract
`POST /functions/v1/trade` with `{ marketId, outcomeId, side: "buy", amount }` or `{ …, side: "sell", shares }`. `verify_jwt = false` in config; the function verifies the bearer token with `auth.getUser`. Planning (`_shared/trade-plan.ts`, 100% coverage) and pricing (`lmsr.ts`) are pure modules; the function only does I/O and retries stale quotes up to 3×. Non-members get 404 like a missing market so ids don't leak across Jollies. Errors are `{ error, code }` with HTTP status = code number.

### ADR-017 — Hydration-safe clock
Relative times and close-time checks render from a server-provided `serverNow`, then switch to a shared 30-second client clock (`useNow`, `useSyncExternalStore`) — no hydration mismatches, no per-component timers.

### ADR-018 — Market creation, resolution and evidence UX
`/j/[id]/new` (market makers only) creates binary markets with an optional opening price (1–99%) or multiple-choice markets (2–10 outcomes) and shows the treasury's worst-case loss (`maxSubsidy`). `/j/[id]/m/[mid]/resolve` (Jolly creator or market author, open markets only) takes a winner, a markdown write-up (react-markdown + GFM; raw HTML never rendered, links `noopener nofollow`) and evidence files. Evidence uploads go to the private `evidence` bucket at `<jolly>/<market>/<uuid>-<name>`; the browser computes SHA-256 and the server stamps `created_at`, then `add_resolution_evidence` records the row. Members view evidence through 10-minute signed URLs. Cancel lives on the same page behind a disclosure with a public reason. Sign-out is `scope: "local"` so it never ends a user's other sessions.

### ADR-019 — Standings are derived, never stored
`src/lib/standings.ts` (unit-tested) computes current standings from balances + positions + outcome `q`, and historical standings by replaying members' ledger entries (cash) and the trade tape (positions, prices) up to an instant. Movement compares ranks now vs 24 h / 7 d ago; sparklines sample 24 replays over two weeks; "calls" come from trades before each resolution. Server loaders (`standings-data.ts`) page through PostgREST's 1000-row cap. The board recomputes live standings from its Realtime state with the same function. No snapshot table, no new money paths; cost is O(trades + ledger) per replay, fine at Jolly scale.

### ADR-020 — Display names are the public identity
Signup collects a required, case-preserving `display_name` (1–60 characters, non-whitespace; spaces allowed). Display names are non-unique and are preferred on every identity surface, including standings, holdings and payouts. The existing globally unique `username` remains an internal compatibility/fallback identifier because profiles and existing clients require it; it is not presented as a handle. The auth trigger accepts `display_name` metadata, retains legacy `username`/`full_name` fallbacks, and existing rows backfill deterministically from their prior display name or username.

### ADR-021 — CI applies migrations; production is checked for drift
Merging used to depend on someone running `supabase db push` by hand. #19's migration reused version 700, the push failed, and #20's renumbered fix was never applied. Separately, five grants and function bodies changed in production outside migrations (#24). Now:
- **PR check:** `check:migrations` requires unique versions, requires new versions to sort after main's latest (`db push` refuses out-of-order versions), and fails on edits to migrations already on main, because production would never re-run them.
- **Deploy:** on `main`, the `deploy` job (after lint, types, unit and DB tests) runs `supabase db push` and then deploys every Edge Function. It runs one at a time and is never cancelled.
- **Drift check:** `check:drift` builds the migrations on a fresh Postgres and compares production with it (read-only): applied versions, functions (body, defaults, language, volatility, settings, `EXECUTE` for the API roles), table and column grants, RLS, policies, triggers and the realtime publication. It runs after every deploy and daily.
- **Stub fidelity:** the stub now mirrors Supabase's default privileges on `public`, so DB tests see the grants production does.
- **Ordering:** Vercel still deploys the web app on its own, so a migration must work with the app version already live (expand first, contract in a later PR).

### ADR-022 — Agent resolution over MCP with Jolly-scoped agent keys
Owners want an AI agent to settle markets: research, capture evidence, write up and resolve. One resolve rule applies on the web and through the agent: the Jolly owner resolves any market; a market maker resolves markets they authored only while their grant is live and has `can_resolve` (new, opt-in; live grants were backfilled to true). `_can_resolve_market_as(market, user)` is that rule; `can_resolve_market`, `cancel_market`, evidence and storage policies all go through it.
- **Transport:** a remote MCP server, Edge Function `mcp` (`verify_jwt = false`), tools `whoami`, `list_resolvable_markets`, `get_market`, `begin_evidence_upload` / `finish_evidence_upload` (signed upload URL, ≤10 MB), `upload_evidence` (inline base64, ≤2 MB), `resolve_market`. No cancel tool.
- **Auth:** agent keys, not OAuth (so Claude.ai/ChatGPT web connectors are out; Claude Code, Codex, Cursor, VS Code work). A key is `jm_` + 64 hex, generated by `create_agent_key` and shown once; only its sha256 is stored, and `key_hash` isn't granted to clients. Keys are scoped to one Jolly, expire within 90 days, are capped at 5 live per user per Jolly, and are revocable by the holder or the Jolly owner. Only people who could resolve their own markets can mint them.
- **Authorization:** a key grants nothing by itself. Every tool calls a service-role-only `agent_*` RPC that checks the key (`_agent_actor`: live, unrevoked) and then the holder's *current* permission, so revoking the grant or clearing the flag stops it resolving or attaching evidence on its next call (it can still read what any member can), and revoking or expiring the key or leaving the Jolly stops it entirely. `grant_market_maker` without `p_can_resolve` keeps the flag of the grant it replaces, so updating an expiry never clears it. The function hashes the bearer before calling SQL and never writes tables itself; storage writes happen only after the SQL check, and uploaded bytes are magic-byte checked against their declared type before being recorded.
- **Agent-only guards:** `agent_resolve_market` requires at least one evidence item and a non-blank write-up. Resolution pays out immediately (no review step).
- **Provenance:** `resolutions.agent_key_id` and `resolution_evidence.agent_key_id` / `source_url` record which key acted and what page the evidence captures.
- **Rollout:** backend first (this schema is backward-compatible with the live web app), UI second, because Vercel deploys independently of migrations (ADR-021).

### ADR-023 — One token file; brand color and data color never mix
The Dec 2026 design brief found Christmas green and red doing double duty as brand decoration and as YES/NO, three label styles, and one-off values on every page. Now:
- **Tokens:** `src/app/tokens.css` holds every color, radius, shadow and type size. Tailwind's default color, radius, shadow and text scales are reset, so only tokens generate utilities. `npm run check:tokens` (CI) fails on raw hex, color functions, arbitrary visual values, px/rem arbitrary lengths and retired names anywhere else in `src/`. `src/lib/brand-colors.ts` mirrors the few hex values non-CSS renderers need (theme-color, OG images); the check verifies the mirror matches.
- **Color families:** brand (ink, cream, paper, gold, deep cranberry, logo evergreen) for chrome and decoration; data (`market-yes/no`, `delta-up/down`) only on prices, probability bars, deltas and Yes/No. Primary buttons are ink. Errors and destructive actions use deep cranberry, which is darker than `market-no`. Data colors never change with the season; seasonal garnish lives in the `--seasonal-*` block.
- **Numbers:** Fraunces has no tabular figures (its only OpenType features are `case`, `liga`, `rvrn`, `ss01`), so the brief's "display serif with tabular figures" can't be met. Owner's call: `num` (Inter tabular) for columns and anything that changes in place; `num-display` (Fraunces) for standalone, static figures such as hero stats and rank.
- **Components:** `Button`/`buttonClass` (one radius, 44px touch targets), `Card` (one border, no shadow; `shadow-pop` only for floating layers), `Eyebrow` (the one small-label style), `Pill`, `Avatar`, `EmptyState`, `MarketCard`, `StandingsRow`. Pages pass layout classes only. The shard motif from the logo (`src/components/shard.tsx`) is the one ornament: leader badge, empty states, seasonal band.
- **Reference:** `/design` renders every token and component state; it is unlinked and `noindex`.
- **Landing when signed in:** the home page is public to everyone; `proxy.ts` only bounces the auth pages to `/app`. Signed-in visitors get "Your Jollys" in the header and an `AppFooter` link back to the landing page and About.
- **Invite link previews:** `/invite/[code]` metadata and its satori-rendered OG image expose only the Jolly name and member count (plus validity); the card embeds `public/brand/logo-mark.png` as a data URI, so rendering needs no network call.

## Open items
- OAuth credentials (Google, GitHub, Apple, Microsoft) — owner.
- `RESEND_API_KEY` + DNS records for `jollymarket.fyi` (Porkbun) — owner. Until then: Supabase's default mailer only delivers to the project team's addresses and rejects custom templates, so magic links / password resets don't reach real users and the branded templates in `supabase/templates/` stay commented out in `config.toml`. Email + password sign-up works without email.
- Apex/`www` DNS at Porkbun pointing at Vercel — owner. Either switch nameservers to `ns1.vercel-dns.com` / `ns2.vercel-dns.com` (then all records, including Resend's, can be managed with `vercel dns`), or add `A @ 76.76.21.21` and `CNAME www cname.vercel-dns.com`. Until then production is only reachable at the Vercel URL behind Vercel Authentication.
- Deferred ideas: OAuth providers once credentials exist; leaving a Jolly; rate limiting `track_event`; server-side pagination past ~1000 trades per Jolly (ADR-015).
