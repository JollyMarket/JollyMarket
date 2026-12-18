# Architecture

## System context

```mermaid
flowchart LR
  user([Browser / mobile])
  subgraph Vercel
    next[Next.js 16 App Router<br/>marketing + app UI]
    va[Vercel Web Analytics]
  end
  subgraph Supabase["Supabase (production project)"]
    auth[Auth<br/>email+password, magic link]
    pg[(Postgres<br/>tables, RLS, PL/pgSQL RPCs)]
    rt[Realtime<br/>postgres_changes]
    fn[Edge Function: trade]
    st[(Storage<br/>resolution evidence)]
  end
  resend[Resend SMTP]

  user --> next
  next --> va
  user -- supabase-js, RLS --> pg
  user -- websocket --> rt
  user -- invoke --> fn
  user -- signed upload/download --> st
  next -- SSR session cookies --> auth
  fn -- service role RPC --> pg
  auth --> resend
  pg --> rt
```

## Components

| Component | Location | Responsibility |
|---|---|---|
| Web app | `src/app` | Marketing site, auth screens, Jolly dashboard, market modal, market-maker and resolution UI |
| Proxy | `src/proxy.ts` | Refreshes the Supabase session cookie on every request |
| LMSR library | `supabase/functions/_shared/lmsr.ts` | Prices, cost function, buy/sell quoting; shared by UI and Edge Function |
| `trade` Edge Function | `supabase/functions/trade` | Authenticates caller, quotes with LMSR, applies via `apply_trade` RPC with optimistic concurrency |
| Database | `supabase/migrations` | Schema, RLS, RPCs for Jolly lifecycle, invites, roles, resolution, cancellation, analytics |
| Storage | bucket `evidence` | Private resolution evidence; access via RLS on `storage.objects` scoped by Jolly membership |

Detailed flows: [flows.md](flows.md). Data model: [data-model.md](data-model.md). Pricing: [pricing.md](pricing.md). Analytics: [analytics.md](analytics.md). Testing: [testing.md](testing.md).
