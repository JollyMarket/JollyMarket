-- Agent resolution over MCP: let an agent answer "what has already settled?" by listing the Jolly's
-- closed (resolved or cancelled) markets. Read-only, same key check and Jolly confinement as the
-- other agent_* RPCs; no resolve-rule filter because a settled outcome is visible to any member.

create function public.agent_list_closed_markets(p_key_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_key public.agent_keys := public._agent_actor(p_key_hash);
begin
  return (
    select coalesce(jsonb_agg(
      public._agent_market_json(mk.id)
        || jsonb_build_object(
          'status', mk.status,
          'cancel_reason', mk.cancel_reason,
          'resolution', (
            select jsonb_build_object(
              'winning_outcome_id', r.winning_outcome_id,
              'winning_outcome_label', o.label,
              'writeup_md', r.writeup_md,
              'resolved_at', r.resolved_at,
              'resolved_by', r.resolved_by,
              'via_agent', r.agent_key_id is not null
            )
            from public.resolutions r
            join public.outcomes o on o.id = r.winning_outcome_id
            where r.market_id = mk.id
          )
        )
      order by mk.resolved_at desc nulls last, mk.cancelled_at desc nulls last, mk.close_time desc nulls last
    ), '[]'::jsonb)
    from public.markets mk
    where mk.jolly_id = v_key.jolly_id
      and mk.status <> 'open'
  );
end;
$$;

-- Privileges ------------------------------------------------------------------------------------

revoke execute on function public.agent_list_closed_markets(text) from public, anon, authenticated;
grant execute on function public.agent_list_closed_markets(text) to service_role;
