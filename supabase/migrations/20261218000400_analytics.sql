-- Product analytics events (ADR-009, docs/analytics.md). Write-only for clients; read via SQL/dashboard.

create table public.analytics_events (
  id bigint generated always as identity primary key,
  name text not null,
  props jsonb not null default '{}'::jsonb check (jsonb_typeof(props) = 'object' and pg_column_size(props) <= 2048),
  user_id uuid references auth.users (id) on delete set null,
  anon_id text check (anon_id ~ '^[0-9a-f-]{36}$'),
  path text check (char_length(path) <= 300),
  created_at timestamptz not null default now()
);
create index analytics_events_name_time on public.analytics_events (name, created_at desc);
create index analytics_events_user on public.analytics_events (user_id, created_at desc);

alter table public.analytics_events enable row level security;
-- No policies: clients cannot read or write the table directly; only track_event inserts.
revoke all on public.analytics_events from anon, authenticated;
grant all on public.analytics_events to service_role;

-- Allow-list mirrors EVENT_NAMES in src/lib/analytics-catalog.ts (asserted by supabase/tests/analytics.test.ts).
create function public.track_event(p_name text, p_props jsonb default '{}'::jsonb, p_path text default null, p_anon_id text default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_name not in (
    'landing_cta_clicked',
    'signup_completed',
    'signup_failed',
    'login_completed',
    'login_failed',
    'magic_link_requested',
    'password_reset_requested',
    'jolly_created',
    'invite_link_created',
    'invite_link_copied',
    'invite_viewed',
    'invite_accepted',
    'market_viewed',
    'trade_completed',
    'trade_failed',
    'market_created',
    'evidence_uploaded',
    'market_resolved',
    'market_cancelled',
    'market_maker_granted'
  ) then
    raise exception 'unknown analytics event %', p_name using errcode = 'JM400';
  end if;
  insert into public.analytics_events (name, props, user_id, anon_id, path)
  values (p_name, coalesce(p_props, '{}'::jsonb), (select auth.uid()), p_anon_id, left(p_path, 300));
end;
$$;

revoke execute on function public.track_event(text, jsonb, text, text) from public;
grant execute on function public.track_event(text, jsonb, text, text) to anon, authenticated;
