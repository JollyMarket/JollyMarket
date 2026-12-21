# Analytics

Two sources (PLAN.md ADR-009):

| Source | What | Where to look |
|---|---|---|
| Vercel Web Analytics | Page views, referrers, devices, countries (Hobby plan: no custom events) | Vercel dashboard → `jollymarket` → Analytics |
| `public.analytics_events` | Product events from `track()` | SQL (Supabase SQL editor or direct connection, read-only) |

```mermaid
flowchart LR
  C[Client component] -- "track(name, props)" --> R[rpc track_event]
  R -- allow-list check --> T[(analytics_events)]
  R -. "user_id = auth.uid()" .-> T
  L[localStorage jm_anon_id] -. anon_id .-> R
```

- `src/lib/analytics-catalog.ts` is the typed catalog; `track()` (`src/lib/analytics.ts`) only accepts catalogued names with their exact prop shapes.
- `track_event` rejects names outside its SQL allow-list; `supabase/tests/analytics.test.ts` fails if the SQL list and `EVENT_NAMES` drift.
- `user_id` is set server-side from the session (never trusted from the client). `anon_id` is a random per-browser UUID so signed-out landing/invite events can be stitched to the account created afterwards.
- Every event also carries `_env` (`production` | `preview` | `development`, from `NEXT_PUBLIC_VERCEL_ENV`) because dev and preview point at the production project; filter on `props->>'_env' = 'production'` for real usage.
- Props never contain PII or user content: no emails, usernames, market titles, write-ups or exact amounts (trade sizes are bucketed).
- Clients can't read the table; anon may insert only through the RPC (accepted risk: spam is possible but harmless at this scale).

## Event catalog

| Event | Fired when | Props | Code |
|---|---|---|---|
| `landing_cta_clicked` | A signed-out visitor clicks a marketing-page CTA (signed-in visitors' links aren't tracked) | `cta`: `nav_signin` \| `nav_signup` \| `hero_create` \| `hero_invite` \| `closing_create` | `src/components/site-chrome.tsx`, `src/app/page.tsx` (`CtaLink`) |
| `signup_completed` | Account created | `via_invite` | `signup-form.tsx` |
| `signup_failed` | Sign-up rejected | `via_invite` | `signup-form.tsx` |
| `login_completed` | Password sign-in succeeded | `method: "password"` | `login-form.tsx` |
| `login_failed` | Password sign-in rejected | `method: "password"` | `login-form.tsx` |
| `magic_link_requested` | Email link sent | — | `login-form.tsx` |
| `password_reset_requested` | Reset email sent | — | `forgot-password/page.tsx` |
| `jolly_created` | `create_jolly` succeeded | — | `create-jolly-form.tsx` |
| `invite_link_created` | Owner made an invite link | `expires`: `never` \| `24h` \| `7d`, `max_uses` | `members/invite-panel.tsx` |
| `invite_link_copied` | Owner copied a link | — | `members/invite-panel.tsx` |
| `invite_viewed` | `/invite/[code]` rendered | `state`: `valid` \| `invalid` \| `member` \| `not_found`, `signed_in` | `invite/[code]/page.tsx` (`TrackOnMount`) |
| `invite_accepted` | `accept_invite` succeeded | — | `invite/[code]/join-button.tsx` |
| `market_viewed` | Market modal opened | `market_type`: `binary` \| `multi`, `status` | `board/market-modal.tsx` |
| `trade_completed` | Trade filled | `side`, `market_type`, `tokens_bucket`: `<1` `1-5` `5-10` `10-25` `25-50` `50+` | `board/trade-panel.tsx` |
| `trade_failed` | Edge Function rejected a trade | `side`, `code` (JMxxx or `network`) | `board/trade-panel.tsx` |
| `market_created` | `create_market` succeeded | `market_type`, `outcomes`, `has_close_time`, `opening_price_set` | `new/new-market-form.tsx` |
| `evidence_uploaded` | Evidence file stored and recorded | `kind`: `image` \| `pdf` \| `text` \| `other`, `size_kb` | `resolve/resolve-form.tsx` |
| `market_resolved` | `resolve_market` succeeded | `evidence_count`, `has_writeup` | `resolve/resolve-form.tsx` |
| `market_cancelled` | `cancel_market` succeeded | `has_reason` | `resolve/resolve-form.tsx` |
| `market_maker_granted` | Owner appointed a market maker | `duration`: `permanent` \| `1d` \| `7d` \| `30d` | `members/market-makers-panel.tsx` |
| `standings_viewed` | Standings page rendered | `period`: `24h` \| `7d`, `members` | `j/[jollyId]/standings/page.tsx` (`TrackOnMount`) |
| `rank_toast_shown` | The user's own trade changed their rank | `direction`: `up` \| `down` | `board/board.tsx` |

Adding an event: extend `EventProps` + `EVENT_NAMES`, add the name to a new migration that replaces `track_event`'s allow-list, update this table.

## Key funnels (SQL)

Invite → signup → join, by `anon_id`:

```sql
with e as (select * from analytics_events where props->>'_env' = 'production'),
     v as (select anon_id, min(created_at) t from e where name = 'invite_viewed' and props->>'state' = 'valid' group by 1),
     s as (select anon_id, min(created_at) t from e where name = 'signup_completed' and (props->>'via_invite')::bool group by 1),
     a as (select anon_id, min(created_at) t from e where name = 'invite_accepted' group by 1)
select count(v.anon_id) viewed, count(s.anon_id) signed_up, count(a.anon_id) joined
from v left join s using (anon_id) left join a using (anon_id);
```

Activation — share of new Jollies with a market and a trade within 24 h:

```sql
select date_trunc('week', j.created_at) week, count(*) jollies,
       count(*) filter (where exists (select 1 from markets m where m.jolly_id = j.id and m.created_at < j.created_at + interval '1 day'))  with_market,
       count(*) filter (where exists (select 1 from trades t where t.jolly_id = j.id and t.created_at < j.created_at + interval '1 day')) with_trade
from jollies j group by 1 order by 1 desc;
```

Trade failures by reason (last 7 days):

```sql
select props->>'code' code, count(*) from analytics_events
where name = 'trade_failed' and props->>'_env' = 'production' and created_at > now() - interval '7 days' group by 1 order by 2 desc;
```
