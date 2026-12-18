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
  UI->>F: POST {market, outcome, side, amount|shares} + user JWT
  F->>F: auth.getUser(JWT)
  loop up to 3 attempts
    F->>DB: read market (b, version, status) + outcomes q
    F->>F: quote with lmsr.ts
    F->>DB: rpc apply_trade(..., expected_version) as service_role
    DB->>DB: lock market row, check version/open/membership/balance/holdings
    DB->>DB: _transfer (2 ledger rows), q += Δ, position upsert, trade insert, version+1
    alt version moved (JM409 stale_quote)
      DB-->>F: retry
    else ok
      DB-->>F: trade row
    end
  end
  F-->>UI: trade + new prices
  DB-)UI: Realtime: outcomes, trades, positions, accounts
```

## Resolution

```mermaid
sequenceDiagram
  actor R as Jolly creator / market author
  participant UI as Resolve page
  participant S as Storage (evidence)
  participant DB as Postgres
  R->>UI: write-up (markdown) + files
  loop each file
    UI->>UI: sha256 in browser
    UI->>S: upload <jolly>/<market>/<uuid>-<name> (RLS: evidence_path_writable)
    UI->>DB: rpc add_resolution_evidence(path, name, type, size, sha256)
  end
  R->>UI: pick winner, confirm
  UI->>DB: rpc resolve_market(market, winner, writeup)
  DB->>DB: lock market; pay round(shares,2) per winning position from market account
  DB->>DB: sweep market account → treasury; insert resolution; status=resolved
  DB-)UI: Realtime: markets, resolutions, accounts
```

## Cancellation

Same authorization as resolution. Each trader receives `max(0, Σ cost)` (buys positive, sells negative) from the market account, all positions are zeroed, and the market account is swept to the treasury.
