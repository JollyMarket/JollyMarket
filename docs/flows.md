# System flows

## Sign-up and invite acceptance

```mermaid
sequenceDiagram
  actor V as Visitor
  participant W as Next.js
  participant A as Supabase Auth
  participant DB as Postgres
  V->>W: GET /invite/{code}
  W->>DB: rpc invite_preview(code) (anon)
  DB-->>W: jolly name, inviter, validity
  alt not signed in
    W-->>V: "Join {Jolly}" → sign up / sign in (next=/invite/{code})
    V->>A: email + password (no verification) or magic link
    A->>DB: insert auth.users → trigger handle_new_user → profiles
    A-->>W: session cookie, redirect back
  end
  V->>W: Accept
  W->>DB: rpc accept_invite(code)
  DB->>DB: lock invite + jolly, check cap/expiry/uses
  DB->>DB: user account, membership, grant 100 from treasury
  DB-->>W: jolly_id
  W-->>V: redirect /j/{jolly_id}
```

## Trade

```mermaid
sequenceDiagram
  actor U as Member
  participant UI as Market modal
  participant F as Edge Function trade
  participant DB as Postgres
  UI->>UI: quoteBuy/quoteSell (lmsr.ts) for preview
  U->>UI: Confirm
  UI->>F: functions.invoke("trade", {marketId, outcomeId, side, amount|shares}) + user JWT
  F->>F: auth.getUser(JWT) (401), parseTradeRequest (400)
  loop up to 25 attempts
    F->>DB: read market (status, close_time, b, version, jolly_id) (404)
    F->>DB: membership → account balance (non-member → 404), outcomes q by position, held shares (sell)
    F->>F: planTrade (trade-plan.ts → lmsr.ts): open (409), outcome (404), balance (402), holdings (409)
    F->>DB: rpc apply_trade(..., expected_version) as service_role
    DB->>DB: lock market row, check version/open/membership/balance/holdings
    DB->>DB: _transfer (2 ledger rows), q += Δ, position upsert, trade insert, version+1
    alt version moved (JM409 stale_quote)
      DB-->>F: JM409 with current version + q (DETAIL): re-plan, no re-read
    else ok
      DB-->>F: trade row
    end
  end
  F-->>UI: 200 {trade, pricesAfter, tokens, shares} or {error, code}
  DB-)UI: Realtime: outcomes, trades, positions, accounts
```

`supabase/functions/trade` runs with `verify_jwt = false` and verifies the bearer token itself, so CORS preflights pass and every failure is JSON. Request body (JSON):

| Field | Type | Rule |
| --- | --- | --- |
| `marketId`, `outcomeId` | uuid | outcome must belong to the market |
| `side` | `"buy"` \| `"sell"` | |
| `amount` (buy) | number | tokens to spend: whole cents, 0.01 ≤ amount ≤ balance |
| `shares` (sell) | number | 0 < shares ≤ held; up to 1e-9 above the holding sells exactly the holding |

Success `200`: `{ trade: trades row, pricesAfter: number[] (outcome position order), tokens: number (paid on buy, received on sell), shares: number }`. Failure: `{ error: string, code: "JMxxx" }` with HTTP status = the code's number: `400` bad input or sell proceeds that floor to 0 · `401` missing/invalid JWT · `402` insufficient balance · `404` market/outcome not found, or caller not a member (hides existence) · `405` not POST · `503` (`JM503`) market still busy after 25 attempts; safe to retry · `409` market not open, past close time or not enough shares · `500` anything else (details only in function logs). With `supabase-js`, a non-2xx arrives as `FunctionsHttpError`; read the body via `await error.context.json()`.

## Resolution

```mermaid
sequenceDiagram
  actor R as Jolly creator / maker who can resolve
  participant UI as Resolve page
  participant S as Storage (evidence)
  participant DB as Postgres
  R->>UI: write-up (markdown) + files
  loop each file
    UI->>UI: sha256 in browser
    UI->>S: upload jolly/market/uuid-name (RLS: evidence_path_writable)
    UI->>DB: rpc add_resolution_evidence(path, name, type, size, sha256)
  end
  R->>UI: pick winner, confirm
  UI->>DB: rpc resolve_market(market, winner, writeup)
  DB->>DB: lock market, pay round(shares, 2) per winning position from market account
  DB->>DB: sweep market account to treasury, insert resolution, status = resolved
  DB-)UI: Realtime: markets, resolutions, accounts
```

Who may resolve: the Jolly creator, any market; a market maker, their own markets, while their grant is live and has "can resolve" (`_can_resolve_market_as`).

## Agent resolution (MCP)

An owner or market maker who can resolve mints an agent key on the Members page and adds `${SUPABASE_URL}/functions/v1/mcp` to their MCP client with `Authorization: Bearer jm_…` (ADR-022).

```mermaid
sequenceDiagram
  actor A as Agent (Claude Code, Codex, …)
  participant F as Edge Function mcp
  participant DB as Postgres (agent_* RPCs)
  participant S as Storage (evidence)
  A->>F: tools/call (Bearer jm_…)
  F->>DB: agent_whoami(sha256(key))
  DB-->>F: key live? holder, jolly (else 401 JM401)
  A->>F: list_resolvable_markets / list_closed_markets / get_market
  F->>DB: agent_list_markets / agent_list_closed_markets / agent_get_market
  A->>F: begin_evidence_upload(market, name, type)
  F->>DB: agent_get_market (open and can_resolve?)
  F-->>A: signed upload URL
  A->>S: PUT file bytes
  A->>F: finish_evidence_upload(market, path, source_url)
  F->>S: download, check size + magic bytes (delete on mismatch)
  F->>DB: agent_add_evidence(..., sha256, source_url)
  A->>F: resolve_market(market, winner, write-up)
  F->>DB: agent_resolve_market: needs evidence + write-up, then the same resolve path
```

Every `agent_*` call re-checks that the key is live and that its holder may still resolve that market, so revoking the key, the grant or the "can resolve" flag stops the agent on its next call. Inline uploads (`upload_evidence`, ≤ 2 MB base64) skip the signed URL. Tool errors come back as `isError` results with `JMxxx: message`.

## Cancellation

Same authorization as resolution. Each trader receives `max(0, Σ cost)` (buys positive, sells negative) from the market account, all positions are zeroed, and the market account is swept to the treasury.
