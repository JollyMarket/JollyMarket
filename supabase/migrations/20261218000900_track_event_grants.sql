-- Restore client access to track_event (docs/analytics.md). Production lost EXECUTE for anon and
-- authenticated outside the migrations (no migration revokes it), so every track() call has failed
-- silently since 2026-12-18 07:37 UTC. Re-assert the grants from 20261218000400_analytics.sql.

revoke execute on function public.track_event(text, jsonb, text, text) from public;
grant execute on function public.track_event(text, jsonb, text, text) to anon, authenticated;
