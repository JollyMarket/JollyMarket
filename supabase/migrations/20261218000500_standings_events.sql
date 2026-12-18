-- Standings feature events (PLAN.md "Feature: Standings"). Replaces track_event's allow-list;
-- must stay identical to EVENT_NAMES in src/lib/analytics-catalog.ts (supabase/tests/analytics.test.ts).

create or replace function public.track_event(p_name text, p_props jsonb default '{}'::jsonb, p_path text default null, p_anon_id text default null)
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
    'market_maker_granted',
    'standings_viewed',
    'rank_toast_shown'
  ) then
    raise exception 'unknown analytics event %', p_name using errcode = 'JM400';
  end if;
  insert into public.analytics_events (name, props, user_id, anon_id, path)
  values (p_name, coalesce(p_props, '{}'::jsonb), (select auth.uid()), p_anon_id, left(p_path, 300));
end;
$$;
