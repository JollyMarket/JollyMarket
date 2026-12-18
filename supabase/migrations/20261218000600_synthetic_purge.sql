-- Cleanup for the synthetic end-to-end suite (e2e/, docs/e2e.md). service_role only, and only for
-- clearly synthetic data: Jollies named "[E2E] …" and users with e2e+…@jollymarket.fyi emails.
-- The ledger stays append-only for everyone else: the trigger allows DELETE only inside a purge.

create or replace function public.ledger_reject_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and current_setting('jm.purging_synthetic', true) = 'on' then
    return old;
  end if;
  raise exception 'ledger_entries is append-only' using errcode = 'JM403';
end;
$$;

create or replace function public.purge_synthetic_jolly(p_jolly uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_ledger integer;
begin
  select j.name into v_name from public.jollies j where j.id = p_jolly;
  if v_name is null then
    return jsonb_build_object('deleted', false);
  end if;
  if v_name not like '[E2E] %' then
    raise exception 'refusing to purge non-synthetic jolly %', p_jolly using errcode = 'JM403';
  end if;
  if not exists (
    select 1 from auth.users u
    where u.id = (select j.creator_id from public.jollies j where j.id = p_jolly)
      and u.email ~ '^e2e\+[a-z0-9-]+@jollymarket\.fyi$'
  ) then
    raise exception 'refusing to purge jolly %: creator is not a synthetic user', p_jolly using errcode = 'JM403';
  end if;
  perform set_config('jm.purging_synthetic', 'on', true);
  delete from public.ledger_entries where jolly_id = p_jolly;
  get diagnostics v_ledger = row_count;
  delete from public.jollies where id = p_jolly;
  perform set_config('jm.purging_synthetic', 'off', true);
  return jsonb_build_object('deleted', true, 'ledger_entries', v_ledger);
end;
$$;

create or replace function public.purge_synthetic_users(p_users uuid[], p_anon_ids text[] default '{}') returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  if exists (
    select 1 from auth.users u
    where u.id = any (p_users) and coalesce(u.email, '') !~ '^e2e\+[a-z0-9-]+@jollymarket\.fyi$'
  ) then
    raise exception 'refusing to purge non-synthetic users' using errcode = 'JM403';
  end if;
  if exists (select 1 from public.jollies j where j.creator_id = any (p_users)) then
    raise exception 'purge their jollies first' using errcode = 'JM409';
  end if;
  -- Signed-out events (landing, invite views) carry only the synthetic browsers' anon ids.
  delete from public.analytics_events where user_id = any (p_users) or anon_id = any (p_anon_ids);
  delete from auth.users where id = any (p_users);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

drop function if exists public.purge_synthetic_users(uuid[]);
revoke execute on function public.purge_synthetic_jolly(uuid), public.purge_synthetic_users(uuid[], text[]) from public, anon, authenticated;
grant execute on function public.purge_synthetic_jolly(uuid), public.purge_synthetic_users(uuid[], text[]) to service_role;
