-- Put back production objects that drifted from the migrations outside any migration (found by
-- comparing production with a fresh build of supabase/migrations; no migration revokes these grants):
--   * track_event lost EXECUTE for anon and authenticated, so every track() call has failed silently
--     since 2026-12-18 07:37 UTC (docs/analytics.md).
--   * evidence_path_readable / _writable / _orphaned lost EXECUTE for authenticated. The storage
--     policies on the evidence bucket call them as the signed-in user, so evidence upload, view and
--     orphan cleanup fail with "permission denied".
--   * purge_synthetic_jolly in production predates its committed definition and lacks the
--     "creator is a synthetic user" guard. Re-created from 20261218000600_synthetic_purge.sql.

revoke execute on function public.track_event(text, jsonb, text, text) from public;
grant execute on function public.track_event(text, jsonb, text, text) to anon, authenticated;

revoke execute on function public.evidence_path_readable(text), public.evidence_path_writable(text),
  public.evidence_path_orphaned(text) from public, anon;
grant execute on function public.evidence_path_readable(text), public.evidence_path_writable(text),
  public.evidence_path_orphaned(text) to authenticated;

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

revoke execute on function public.purge_synthetic_jolly(uuid) from public, anon, authenticated;
grant execute on function public.purge_synthetic_jolly(uuid) to service_role;
