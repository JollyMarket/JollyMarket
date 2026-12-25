# Data model

Source of truth: `supabase/migrations/`. Tests: `supabase/tests/`.

```mermaid
erDiagram
  auth_users ||--|| profiles : "1:1 (trigger)"
  profiles ||--o{ jollies : creates
  jollies ||--|{ accounts : owns
  jollies ||--|{ memberships : has
  profiles ||--o{ memberships : joins
  memberships ||--|| accounts : "user account"
  jollies ||--o{ invites : issues
  memberships ||--o{ market_maker_grants : "appointed"
  jollies ||--o{ markets : contains
  markets ||--|| accounts : "market (MM) account"
  markets ||--|{ outcomes : has
  outcomes ||--o{ positions : held
  profiles ||--o{ positions : holds
  markets ||--o{ trades : records
  outcomes ||--o{ trades : of
  markets ||--o| resolutions : "resolved by"
  markets ||--o{ resolution_evidence : attaches
  memberships ||--o{ agent_keys : mints
  agent_keys ||--o{ resolutions : "acted via"
  agent_keys ||--o{ resolution_evidence : "uploaded via"
  accounts ||--o{ ledger_entries : "debited/credited"
```

## Tables

| Table | Purpose | Key columns / constraints |
|---|---|---|
| `profiles` | Identity (no money). Created by trigger on `auth.users` insert. | `display_name` nonblank, 1–60 chars, non-unique; `username` `^[a-z0-9_]{3,24}$`, unique internal fallback |
| `jollies` | Tenant. | `starting_balance` (100), `default_b` (25 = `DEFAULT_B`), `member_cap` (20) |
| `accounts` | Every token lives here. | `kind ∈ {user, treasury, market}`; one treasury per Jolly; one user account per (Jolly, user); user balances `≥ 0` |
| `memberships` | User ∈ Jolly, with role `owner`/`member` and their account. | PK `(jolly_id, user_id)` |
| `market_maker_grants` | Owner-appointed market makers; permanent (`expires_at` NULL) or temporary. | live = `revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())`; `can_resolve` lets the maker resolve their own markets |
| `invites` | Shareable codes. | 10-char code (31-symbol alphabet), optional `expires_at`, `max_uses`; `revoked_at` |
| `markets` | A question. | `b` materialized at creation (never NULL); `version` for optimistic concurrency; `status ∈ {open, resolved, cancelled}` |
| `outcomes` | Answers; binary = Yes/No. | `q` exact double, `initial_q`; price derived, never stored |
| `positions` | Materialized holdings. | PK `(user_id, outcome_id)`, `shares ≥ 0`, `avg_cost` |
| `trades` | Fills against the market account. | `cost` signed from the trader's view (+ buy, − sell); `counterparty_account_id` = market account |
| `resolutions` | 1:1 with resolved markets. | `winning_outcome_id`, `writeup_md` (markdown), `agent_key_id` when an agent resolved |
| `resolution_evidence` | Files in Storage bucket `evidence`. | path `<jolly>/<market>/<file>`, `sha256`, server `created_at` timestamp, optional `source_url` (http/https), `agent_key_id` when an agent uploaded |
| `agent_keys` | Bearer keys for the `mcp` Edge Function, scoped to one Jolly (ADR-022). | `key_hash` = sha256 of the key (never readable by clients), `key_prefix` for display, `expires_at` ≤ 90 days, `revoked_at`, `last_used_at`; cascades with the membership |
| `ledger_entries` | Append-only double-entry log. | two rows per `txn_id` summing to 0 (deferred trigger); `type ∈ {grant, trade, payout, refund, sweep}`; FKs `ON DELETE RESTRICT` (history pins Jollies and accounts) |

Jolly-scoped tables carry a denormalized `jolly_id` so RLS is one indexed `is_member(jolly_id)` check and Realtime can filter with `jolly_id=eq.<id>`.

## Money

```mermaid
flowchart LR
  T[(Treasury)] -- grant 100 on join --> U[(User account)]
  U -- trade: buy cost --> M[(Market account)]
  M -- trade: sell proceeds --> U
  M -- payout: winning shares --> U
  M -- refund: net cost on cancel --> U
  M <-- sweep: remainder at close --> T
```

Invariants (asserted in `supabase/tests/money.test.ts`):

1. Per Jolly, `Σ accounts.balance = 0`. The treasury starts at `−100 × members` (the "mint", PRD §4) and absorbs each market's P&L at close.
2. Every account's balance equals the sum of its ledger entries.
3. Every `txn_id` nets to zero; `ledger_entries` rejects UPDATE/DELETE.
4. A resolved or cancelled market's account balance is exactly 0 (ADR-002).
5. User balances never go negative.

## Access

- Clients have `SELECT` only, filtered by RLS: Jolly data requires membership; invites require being the Jolly creator; profiles are visible to people sharing a Jolly.
- All writes go through `SECURITY DEFINER` RPCs with `search_path = ''`.
- `apply_trade` is executable by `service_role` only (the `trade` Edge Function); so are the `agent_*` RPCs (the `mcp` Edge Function), which take the sha256 of an agent key and re-check the holder's permission on every call.
- **Resolve rule** (`_can_resolve_market_as`): the Jolly creator may resolve or cancel any market; a market maker may resolve or cancel markets they authored only while their grant is live and has `can_resolve`. It applies to the web RPCs, evidence storage and agents alike.
- `invite_preview(code)` is the only function `anon` may call.

| RPC | Who | Effect |
|---|---|---|
| `create_jolly(name, description)` | any signed-in user | Jolly + treasury + owner membership seeded 100 |
| `create_invite(jolly, expires_at, max_uses)` / `revoke_invite(id)` | Jolly creator | invite lifecycle |
| `invite_preview(code)` | anyone | Jolly name, inviter, member count, validity |
| `accept_invite(code)` | signed-in user | membership + 100-token grant; idempotent; respects cap/expiry/uses |
| `grant_market_maker(jolly, user, expires_at, can_resolve)` / `revoke_market_maker(jolly, user)` | Jolly creator | one live grant per user |
| `create_market(jolly, title, description, outcomes[], close_time, initial_yes_price)` | market makers | market + MM account + outcomes |
| `apply_trade(user, market, outcome, side, shares, tokens, expected_version)` | service role | see [flows.md](flows.md#trade) |
| `resolve_market(market, winner, writeup_md)` | resolve rule | payouts, sweep, resolution row |
| `cancel_market(market, reason)` | resolve rule | refunds, sweep |
| `add_resolution_evidence(market, path, …)` | resolve rule, open markets | evidence row for an uploaded file; until recorded, the uploader may delete the object (`evidence_delete_orphan` policy), after that it is immutable |
| `can_resolve_market(market)` / `can_resolve_in_jolly(jolly)` | signed-in user | the resolve rule for one market / for the caller's own markets in a Jolly |
| `create_agent_key(jolly, name, expires_at)` / `revoke_agent_key(id)` | Jolly creator or maker with `can_resolve` / the holder or Jolly creator | returns the plaintext key once; max 5 live per user per Jolly |
| `agent_whoami`, `agent_list_markets`, `agent_list_closed_markets`, `agent_get_market`, `agent_add_evidence`, `agent_resolve_market` | service role (`mcp`) | key check, then the holder's resolve rule; resolving needs evidence and a write-up |

## Error codes

RPCs raise custom SQLSTATEs that the UI maps to messages: `JM400` bad input · `JM401` unauthenticated · `JM402` insufficient balance · `JM403` forbidden · `JM404` not found · `JM405` method not allowed (Edge Function only) · `JM409` conflict (stale quote, closed market, invalid invite; a stale quote's DETAIL is JSON `{version, outcomes: [{id, q}]}` for an immediate re-quote) · `JM503` market busy (Edge Function only; contention outlasted every attempt, retry) · `JM500` invariant violation.
