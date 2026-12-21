# Architecture

## System context

```mermaid
flowchart LR
  user([Browser / mobile])
  agent([AI agent<br/>Claude Code, Codex, …])
  subgraph Vercel
    next[Next.js 16 App Router<br/>marketing + app UI]
    va[Vercel Web Analytics]
  end
  subgraph Supabase["Supabase (production project)"]
    auth[Auth<br/>email+password, magic link]
    pg[(Postgres<br/>tables, RLS, PL/pgSQL RPCs)]
    rt[Realtime<br/>postgres_changes]
    fn[Edge Function: trade]
    mcp[Edge Function: mcp]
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
  agent -- "MCP over HTTP, agent key" --> mcp
  mcp -- "service role agent_* RPC" --> pg
  mcp -- "evidence after SQL check" --> st
  auth --> resend
  pg --> rt
```

## Components

| Component | Location | Responsibility |
|---|---|---|
| Web app | `src/app` | Marketing site, auth screens, Jolly dashboard, market modal, market-maker and resolution UI |
| Proxy | `src/proxy.ts` | Refreshes the Supabase session cookie on every request |
| LMSR library | `supabase/functions/_shared/lmsr.ts` | Prices, cost function, buy/sell quoting; shared by UI and Edge Function |
| `trade` Edge Function | `supabase/functions/trade` + `_shared/trade-plan.ts` | Authenticates caller, plans/quotes with LMSR, applies via `apply_trade` RPC with optimistic concurrency (ADR-016) |
| `mcp` Edge Function | `supabase/functions/mcp` + `_shared/agent-auth.ts`, `_shared/evidence.ts` | Remote MCP server for agent resolution; authenticates agent keys, authorizes every tool through `agent_*` RPCs (ADR-022) |
| Market board | `src/app/j/[jollyId]`, `src/components/board`, `src/lib/board.ts` | Server snapshot + Realtime reducer; tiles, modal (`?m=`), trade panel, chart, leaderboard (ADR-015) |
| Standings | `src/lib/standings.ts`, `src/lib/standings-data.ts`, `src/app/j/[jollyId]/standings` | Net-worth ranking, movement, sparklines, calls; header rank chip, board sidebar, rank toast (ADR-019) |
| Jolly admin | `src/app/app`, `src/app/invite/[code]`, `src/app/j/[jollyId]/members` | Jolly list/create, invite landing + accept, members, invite links, market-maker grants |
| Database | `supabase/migrations` | Schema, RLS, RPCs for Jolly lifecycle, invites, roles, resolution, cancellation, analytics |
| Storage | bucket `evidence` | Private resolution evidence; access via RLS on `storage.objects` scoped by Jolly membership |

Detailed flows: [flows.md](flows.md). Data model: [data-model.md](data-model.md). Pricing: [pricing.md](pricing.md). Analytics: [analytics.md](analytics.md). Testing: [testing.md](testing.md).
