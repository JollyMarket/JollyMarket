# JollyMarket — Product Requirements (PRD)

> **Immutable.** Settled 2026-12-18. This document records the original requirements for look-back only.
> Decisions made after this point live in [PLAN.md](PLAN.md).

## Product characteristics

- Multi-tenant public site where any new user can sign up and create a **Jolly**: a private, invite-only space containing zero or more markets (binary questions). The creator can send invites for users to join their specific Jolly.
- Only with an invite code can a user join another Jolly. Clicking through an invite prompts for account creation if the user doesn't exist yet.
- Users may be invited to and join more than one Jolly.
- The public site only shows marketing and nondescript sample markets and blurred text, pitches the platform, and invites visitors to create an account and Jolly.
- Once authenticated, if the user belongs to any Jolly(s), the UI resembles Polymarket: current market tiles show existing prediction values (and the user's own prediction), and when clicked expand to a larger modal view (or full-screen on mobile) with more data and the ability to register a prediction.
- The Jolly creator is the default market maker for new markets, but can also assign permanent or temporary market-maker status to user(s) within the Jolly.
- The market-maker interface (for those with adequate role) allows creating new Markets and Outcomes; only the Jolly creator and the author of a particular Market are able to define its Resolution.
- The Resolution interface allows a markdown write-up and attached binary evidence (e.g. timestamped screenshots).

## 1. Scope

Binary (optionally multi-outcome) prediction markets. Fictitious currency, mintable treasury.
5–20 users, lifetime budget of 100 tokens each. LMSR market maker. No order book.

## 2. Entities

### Account (the money layer — every token lives here)
- `id`
- `kind` — `user | treasury | market`
- `owner_user_id` — FK to User; NULL for treasury and market accounts
- `is_treasury` — bool (at most one treasury account)
- `balance` — tokens (signed; treasury and market accounts may go negative)

### User (identity layer — no money)
- `id`, `username`
- `account_id` — FK to Account (kind='user'); starts at 100 tokens

### Market
- `id`, `creator_id`, `title`, `description`
- `status` — `open | resolved | cancelled`
- `b` — LMSR liquidity param; NULL → global `DEFAULT_B` (25)
- `q_i` — outstanding shares sold by MM, one per outcome (binary: `q_yes`, `q_no`)
- `account_id` — FK to Account (kind='market'); this market's MM account (optional per-market isolation)
- `close_time`, `created_at`

### Outcome
- `id`, `market_id`, `label`
- `current_price` — DERIVED from `q` at read time; never stored as truth

### Position (derived/materialized from trades)
- `user_id`, `market_id`, `outcome_id`, `shares`, `avg_cost`

### Trade
- `id`, `market_id`, `outcome_id`, `user_id`
- `side` — `buy | sell`
- `qty` (shares), `cost` (tokens, signed), `price` (cost/qty, informational)
- `counterparty_account_id` — the market's MM account
- `created_at`

### Resolution
- `market_id` (1:1), `winning_outcome_id`, `resolved_by`, `resolved_at`

### LedgerEntry (append-only; single money path)
- `id`, `account_id`, `amount` (signed), `type` (`trade | payout`), `ref_id`, `created_at`

## 3. Relationships
- User 1:1 Account (kind='user')
- Market 1:1 Account (kind='market') — per-market MM account
- Treasury = one Account (kind='treasury', owner_user_id NULL)
- Market → Outcomes (1:N); Market → Resolution (1:1)
- Trade → (Market, Outcome, User, counterparty Account)
- Position → (User, Market, Outcome)
- LedgerEntry → Account (N:1); references Trade or Resolution

## 4. Treasury & Money Flow
- **Treasury is an Account, not a User.** No username, no budget, no positions. It may go negative (minted on demand).
- **Every token movement is a debit/credit pair on Accounts**, recorded as two LedgerEntry rows:
  - Trade: `user.account −cost`, `market.account +cost`
  - Payout: `market.account −payout`, `user.account +payout`
- **Conservation invariant** holds mechanically for non-mint ops: `sum(account.balance) == initial user budgets` (plus any treasury mint).
- User budgets (100) are fixed for life; no top-ups, deposits, or withdrawals.
- Excluding the treasury from user-facing queries is a clean filter: `WHERE kind = 'user'`.

**Why per-market MM accounts:** each market's Account absorbs its own MM P&L, so trades in different markets don't contend on one treasury row. The treasury is the ultimate backstop / mint source; per-market accounts may go negative and the treasury covers them at resolution (or collapse them into the treasury for simplicity — see §7).

## 5. Pricing (LMSR, per market)

```
Binary market, shares q_yes, q_no, liquidity b:
price_yes = exp(q_yes/b) / (exp(q_yes/b) + exp(q_no/b))
price_no  = 1 - price_yes

C(q_yes, q_no) = b * ln(exp(q_yes/b) + exp(q_no/b))
```

- **Buy Δ shares of outcome i**: `cost = C(q_i + Δ) − C(q_i)`; debit user, credit market account, `q_i += Δ`.
- **Sell Δ shares**: negative of the above.
- **`current_price`** recomputed from `q` on every read; never canonical.
- **Multi-outcome**: `price_i = exp(q_i/b) / Σ_j exp(q_j/b)`; same cost-function difference.
- **Initial price**: default `q_i = 0` → uniform `1/N` (binary 0.5). Creator override (binary) to price `p`: `q_yes = b·ln(p/(1−p))`, `q_no = 0`.

## 6. Liquidity Parameter `b`
- Global default `DEFAULT_B = 25` (≈ `BUDGET / 4`). `Market.b` nullable → falls back to default.
- Near 0.5, a Δ-token trade moves price ≈ `Δ/(4b)`. `b=25` → 10-token trade ≈ 0.10 move.
- Max MM subsidy per binary market ≈ `b·ln(2)` ≈ 17 tokens (absorbed by market/treasury account).
- `b` is **fixed per market** for its lifetime; do not mutate mid-market (breaks path-independence).
- Revisit `DEFAULT_B` as typical per-market volume is learned; size `b ≈ expected_lifetime_volume / 4` for full-range movement.
- Fixed `b` + heavy volume → price stiffens and asymptotes toward 0/1 (tails are exponential); not a toy-scale concern.

## 7. Trading Flow (atomic)
1. Read `q` for the market; compute `cost` for requested Δ shares.
2. If buy: require `user.account.balance ≥ cost`; else reject.
3. In one transaction (lock the Market row for `q` updates):
   - Debit `user.account` by `cost`; credit `market.account` by `cost`.
   - Update `q_i`.
   - Insert `Trade(counterparty_account_id = market.account)`.
   - Upsert `Position`.
   - Insert two `LedgerEntry` rows (user, market account).
4. `current_price` reflects new `q` on next read.

Rounding: keep `q` exact; round only token `cost` to smallest unit; derive price from `q`, never from rounded trade prices.

## 8. Resolution & Settlement
- On resolve: freeze trading; set `Outcome.current_price` = 1.0 (winner) / 0.0 (losers).
- For each winning Position: pay `shares` tokens **from the market's MM account** to the user's account (atomic `LedgerEntry(type='payout')`), and zero the position.
- Losing shares pay 0; no clawback.
- **Treasury reconciliation:** the market account may be negative (MM losses). Either (a) leave it negative and let the treasury account hold offsetting mint, or (b) at resolution, transfer `market.account.balance` to/from the treasury account so market accounts settle to zero. Pick one; (b) keeps the ledger tidier.
- User balances may grow across markets via MM subsidy — expected.

## 9. Deliberate Omissions (toy scope)
- No order book / user-to-user matching (`Trade.counterparty_account_id` leaves room).
- No fees, deposits, withdrawals, top-ups.
- No `PriceSnapshot` time-series — derive charts from `Trade`.
- No per-market `b` UI — config default only.
- Budget exhaustion is a valid terminal state (user becomes spectator).
- Single treasury, single global `DEFAULT_B`; per-market accounts optional for isolation.

## 10. Platform & delivery requirements
- Frontend hosted on Vercel with the purchased custom domain.
- UI closely resembles a simplified Polymarket, responsive for mobile, with color and branding vaguely, subtly holiday- and Oreo-themed (subtlety is key). A good Google webfont for the logo lockup with "JollyMarket", chosen as an expert brand/UX designer would.
- Backend on Supabase using its features as appropriate: Postgres, PL/pgSQL, Edge Functions, Storage, Realtime, etc.
- Dev, preview and prod initially all point at the production Supabase instance. Development may use a direct Postgres connection for analysis and checks, but mutates production data only when explicitly authorized by the owner. Reviewers using Vercel previews refrain from mutating interactions; feature branches may use temporary mocks for mutating functionality.
- All credentials live in `.env` (gitignored); missing ones are called out to the owner.
- Sign-in via standard social/OAuth providers (Google, GitHub, Apple, Microsoft, …); no email verification for now.
- Custom app name JollyMarket and the logo (or derivatives) used across app surfaces and communications, including auth and support emails.
- Product analytics via Vercel Analytics for key user flows and interactions.
- Architecture diagrams and documentation of system flows and key components in `./docs` (text + mermaid); data model and pricing documented; analytics events catalogued as implemented.
- Documentation set: this immutable PRD, a living PLAN.md, README.md kept in sync, and a minimal AGENTS.md (≤ 250 lines).
- All market-pricing math has 100% unit-test coverage; other code paths are bucketed test-critical / test-preferred / test-optional with a documented rubric.
- Workflow: each plan section on a feature branch → PR via `gh`; once CI and the Vercel preview are green, an adversarial sub-agent reviews and posts one comment; the author addresses issues; browser automation verifies UI and saves screenshots under `./verifications/<PR>`; then merge.
- Vercel previews on push; GitHub Actions run lint, types, and tests.

## Clarifications (owner answers, 2026-12-18)

| Topic | Decision |
|---|---|
| Money scope | **Per-Jolly economy.** Each membership gets its own 100-token user account; each Jolly has its own treasury. Tenants are economically isolated. |
| Production DB | Blanket authorization for schema migrations and for a clearly-labelled test Jolly + test users used in browser verification. Real-user data is never touched without asking. |
| Sign-in at launch | Email + password (no verification) and email magic link. Social providers deferred until the owner supplies OAuth credentials. |
| Email | Resend as custom SMTP for branded auth/support email; sender `hello@jollymarket.fyi`. |
| Analytics | Vercel Analytics for page views (Hobby plan); custom events via a bespoke `track()` that writes to Supabase. |
| Cancelled market | Refund each user's net cost (buys − sells, floored at 0) from the market account; treasury absorbs the difference. |
