-- Agent resolution over MCP with Jolly-scoped agent keys (PLAN.md ADR-022).
--   * market_maker_grants.can_resolve: a market maker may resolve the markets they wrote only with
--     this flag on a live grant. The Jolly owner can resolve any market. Same rule on the web and
--     through an agent.
--   * agent_keys: owner/market-maker-minted bearer keys, stored as sha256 only, scoped to one Jolly.
--   * agent_* RPCs (service_role only) used by the `mcp` Edge Function; every call re-checks the key
--     holder's live permission.
--   * resolutions / resolution_evidence record which agent key acted.

-- Grant flag ------------------------------------------------------------------------------------

alter table public.market_maker_grants add column can_resolve boolean not null default false;
-- Live grants keep today's behaviour (authors could always resolve their own markets).
update public.market_maker_grants set can_resolve = true
  where revoked_at is null and (expires_at is null or expires_at > now());

-- Agent keys ------------------------------------------------------------------------------------

create table public.agent_keys (
  id uuid primary key default gen_random_uuid(),
  jolly_id uuid not null,
  user_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  -- 'jm_' + first 8 hex, for display.
  key_prefix text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  -- Leaving the Jolly deletes the holder's keys.
  foreign key (jolly_id, user_id) references public.memberships (jolly_id, user_id) on delete cascade
);
create index agent_keys_jolly_user_idx on public.agent_keys (jolly_id, user_id);

alter table public.agent_keys enable row level security;
create policy agent_keys_select on public.agent_keys for select to authenticated
  using (user_id = (select auth.uid()) or public.is_jolly_owner(jolly_id));
-- Explicit: platform default privileges would otherwise expose key_hash to clients.
revoke all on public.agent_keys from anon, authenticated;
grant select (id, jolly_id, user_id, name, key_prefix, expires_at, revoked_at, last_used_at, created_at)
  on public.agent_keys to authenticated;
grant all on public.agent_keys to service_role;

-- Provenance ------------------------------------------------------------------------------------

alter table public.resolutions add column agent_key_id uuid references public.agent_keys (id) on delete set null;
alter table public.resolution_evidence
  add column agent_key_id uuid references public.agent_keys (id) on delete set null,
  add column source_url text check (source_url is null or (char_length(source_url) <= 2000 and source_url ~ '^https?://'));

-- Permission helpers ----------------------------------------------------------------------------

-- Owner, or a live market-maker grant with can_resolve: may resolve their own markets in this Jolly.
create function public._can_resolve_own_in_jolly(p_jolly uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.jollies j where j.id = p_jolly and j.creator_id = p_user)
    or exists (
      select 1 from public.market_maker_grants g
      where g.jolly_id = p_jolly and g.user_id = p_user
        and g.revoked_at is null
        and (g.expires_at is null or g.expires_at > now())
        and g.can_resolve
    );
$$;

-- The one resolve rule: the Jolly owner for any market; a market maker allowed to resolve for their own.
create function public._can_resolve_market_as(p_market uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.markets mk
    join public.jollies j on j.id = mk.jolly_id
    where mk.id = p_market
      and (j.creator_id = p_user
           or (mk.creator_id = p_user and public._can_resolve_own_in_jolly(mk.jolly_id, p_user)))
  );
$$;

create or replace function public.can_resolve_market(p_market uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public._can_resolve_market_as(p_market, (select auth.uid()));
$$;

create function public.can_resolve_in_jolly(p_jolly uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_member(p_jolly) and public._can_resolve_own_in_jolly(p_jolly, (select auth.uid()));
$$;

-- Market makers ---------------------------------------------------------------------------------

drop function public.grant_market_maker(uuid, uuid, timestamptz);
-- p_can_resolve null keeps the flag of the live grant being replaced (false for a new grant), so callers
-- that don't know about the flag (the web app before it shipped) can update an expiry without clearing it.
create function public.grant_market_maker(
  p_jolly uuid, p_user uuid, p_expires_at timestamptz default null, p_can_resolve boolean default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public._require_uid();
  v_grant uuid;
  v_can_resolve boolean;
begin
  if not public.is_jolly_owner(p_jolly) then
    raise exception 'only the jolly creator can appoint market makers' using errcode = 'JM403';
  end if;
  if not exists (select 1 from public.memberships m where m.jolly_id = p_jolly and m.user_id = p_user) then
    raise exception 'user is not a member of this jolly' using errcode = 'JM404';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'expiry must be in the future' using errcode = 'JM400';
  end if;
  select g.can_resolve into v_can_resolve
  from public.market_maker_grants g
  where g.jolly_id = p_jolly and g.user_id = p_user
    and g.revoked_at is null and (g.expires_at is null or g.expires_at > now());
  -- One live grant per user: revoke any existing before issuing the new one.
  update public.market_maker_grants set revoked_at = now()
  where jolly_id = p_jolly and user_id = p_user and revoked_at is null;
  insert into public.market_maker_grants (jolly_id, user_id, granted_by, expires_at, can_resolve)
  values (p_jolly, p_user, v_uid, p_expires_at, coalesce(p_can_resolve, v_can_resolve, false))
  returning id into v_grant;
  return v_grant;
end;
$$;

-- Resolution ------------------------------------------------------------------------------------

-- Shared by resolve_market (web, p_agent_key null) and agent_resolve_market.
create function public._resolve_market(
  p_actor uuid, p_market uuid, p_winning_outcome uuid, p_writeup_md text, p_agent_key uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_market public.markets;
  v_pos record;
  v_payout numeric;
begin
  select * into v_market from public.markets mk where mk.id = p_market for update;
  if v_market.id is null or not exists (
    select 1 from public.memberships m where m.jolly_id = v_market.jolly_id and m.user_id = p_actor
  ) then
    raise exception 'market not found' using errcode = 'JM404';
  end if;
  if not public._can_resolve_market_as(p_market, p_actor) then
    raise exception 'you cannot resolve this market' using errcode = 'JM403';
  end if;
  if v_market.status <> 'open' then
    raise exception 'market is already %', v_market.status using errcode = 'JM409';
  end if;
  if not exists (select 1 from public.outcomes o where o.id = p_winning_outcome and o.market_id = p_market) then
    raise exception 'outcome not in market' using errcode = 'JM404';
  end if;

  for v_pos in
    select ps.user_id, ps.shares, m.account_id
    from public.positions ps
    join public.memberships m on m.jolly_id = ps.jolly_id and m.user_id = ps.user_id
    where ps.outcome_id = p_winning_outcome and ps.shares > 0
    order by m.account_id
  loop
    v_payout := round(v_pos.shares::numeric, 2);
    if v_payout > 0 then
      perform public._transfer(v_market.jolly_id, v_market.account_id, v_pos.account_id, v_payout, 'payout', p_market);
    end if;
    update public.positions set shares = 0, updated_at = now()
    where user_id = v_pos.user_id and outcome_id = p_winning_outcome;
  end loop;
  -- Losing positions are zeroed too: every position is worthless once resolved, and a stale
  -- "Your position" block in the UI would be a lie.
  update public.positions set shares = 0, updated_at = now()
  where market_id = p_market and shares > 0;

  perform public._sweep_market(p_market);
  insert into public.resolutions (market_id, jolly_id, winning_outcome_id, resolved_by, writeup_md, agent_key_id)
  values (p_market, v_market.jolly_id, p_winning_outcome, p_actor, coalesce(p_writeup_md, ''), p_agent_key);
  update public.markets set status = 'resolved', resolved_at = now(), version = version + 1 where id = p_market;
end;
$$;

create or replace function public.resolve_market(p_market uuid, p_winning_outcome uuid, p_writeup_md text default '')
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._resolve_market(public._require_uid(), p_market, p_winning_outcome, p_writeup_md, null);
end;
$$;

create or replace function public.cancel_market(p_market uuid, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_market public.markets;
  v_row record;
begin
  perform public._require_uid();
  select * into v_market from public.markets mk where mk.id = p_market for update;
  if v_market.id is null or not public.is_member(v_market.jolly_id) then
    raise exception 'market not found' using errcode = 'JM404';
  end if;
  if not public.can_resolve_market(p_market) then
    raise exception 'you cannot cancel this market' using errcode = 'JM403';
  end if;
  if v_market.status <> 'open' then
    raise exception 'market is already %', v_market.status using errcode = 'JM409';
  end if;

  -- Refund net cost (buys − sells), floored at 0 (ADR-006).
  for v_row in
    select t.user_id, m.account_id, sum(t.cost) as net
    from public.trades t
    join public.memberships m on m.jolly_id = t.jolly_id and m.user_id = t.user_id
    where t.market_id = p_market
    group by t.user_id, m.account_id
    order by m.account_id
  loop
    if v_row.net > 0 then
      perform public._transfer(v_market.jolly_id, v_market.account_id, v_row.account_id, v_row.net, 'refund', p_market);
    end if;
  end loop;
  update public.positions set shares = 0, updated_at = now() where market_id = p_market and shares > 0;

  perform public._sweep_market(p_market);
  update public.markets
    set status = 'cancelled', cancelled_at = now(), cancel_reason = nullif(btrim(p_reason), ''), version = version + 1
    where id = p_market;
end;
$$;

-- Evidence --------------------------------------------------------------------------------------

-- Shared by add_resolution_evidence (web) and agent_add_evidence.
create function public._record_evidence(
  p_actor uuid, p_market uuid, p_storage_path text, p_file_name text, p_content_type text,
  p_size_bytes integer, p_sha256 text, p_source_url text, p_agent_key uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_market public.markets;
  v_id uuid;
begin
  -- Shared lock: a concurrent resolve (FOR UPDATE) finishes first, so the status check below sees it.
  select * into v_market from public.markets mk where mk.id = p_market for share;
  if v_market.id is null or not public._can_resolve_market_as(p_market, p_actor) then
    raise exception 'you cannot attach evidence to this market' using errcode = 'JM403';
  end if;
  if v_market.status <> 'open' then
    raise exception 'market is already %', v_market.status using errcode = 'JM409';
  end if;
  if p_storage_path not like v_market.jolly_id::text || '/' || p_market::text || '/%' then
    raise exception 'evidence must live under %/%/', v_market.jolly_id, p_market using errcode = 'JM400';
  end if;
  if p_source_url is not null and (char_length(p_source_url) > 2000 or p_source_url !~ '^https?://') then
    raise exception 'source_url must be an http(s) URL up to 2000 characters' using errcode = 'JM400';
  end if;
  begin
    insert into public.resolution_evidence (
      jolly_id, market_id, storage_path, file_name, content_type, size_bytes, sha256, uploaded_by, source_url, agent_key_id
    )
    values (
      v_market.jolly_id, p_market, p_storage_path, p_file_name, p_content_type, p_size_bytes, lower(p_sha256), p_actor,
      p_source_url, p_agent_key
    )
    returning id into v_id;
  exception when unique_violation then
    -- storage_path is the only unique column a caller controls (e.g. two finishes racing on one upload).
    raise exception 'this file is already recorded as evidence' using errcode = 'JM409';
  end;
  return v_id;
end;
$$;

create or replace function public.add_resolution_evidence(
  p_market uuid, p_storage_path text, p_file_name text, p_content_type text, p_size_bytes integer, p_sha256 text
) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  return public._record_evidence(
    public._require_uid(), p_market, p_storage_path, p_file_name, p_content_type, p_size_bytes, p_sha256, null, null
  );
end;
$$;

-- Agent key lifecycle (signed-in users) ---------------------------------------------------------

-- Returns the plaintext key once; only its sha256 is stored.
create function public.create_agent_key(p_jolly uuid, p_name text, p_expires_at timestamptz) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public._require_uid();
  v_key text;
begin
  if not public._can_resolve_own_in_jolly(p_jolly, v_uid) then
    raise exception 'only the jolly owner or market makers allowed to resolve can create agent keys'
      using errcode = 'JM403';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 60 then
    raise exception 'key name must be 1 to 60 characters' using errcode = 'JM400';
  end if;
  -- 90 days in hours, not calendar days, so the bound doesn't shift with the session time zone's DST.
  if p_expires_at is null or p_expires_at <= now() or p_expires_at > now() + interval '2160 hours 1 minute' then
    raise exception 'agent keys must expire within 90 days' using errcode = 'JM400';
  end if;
  -- Serialize this user's key creation in this Jolly so concurrent calls can't pass the cap.
  perform 1 from public.memberships m where m.jolly_id = p_jolly and m.user_id = v_uid for no key update;
  if (
    select count(*) from public.agent_keys k
    where k.jolly_id = p_jolly and k.user_id = v_uid and k.revoked_at is null and k.expires_at > now()
  ) >= 5 then
    raise exception 'you already have 5 active agent keys in this jolly; revoke one first' using errcode = 'JM409';
  end if;
  v_key := 'jm_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.agent_keys (jolly_id, user_id, name, key_hash, key_prefix, expires_at)
  values (p_jolly, v_uid, btrim(p_name), encode(sha256(convert_to(v_key, 'UTF8')), 'hex'), left(v_key, 11), p_expires_at);
  return v_key;
end;
$$;

-- The holder revokes their own keys; the Jolly owner revokes any key in their Jolly.
create function public.revoke_agent_key(p_key uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public._require_uid();
  v_key public.agent_keys;
begin
  select * into v_key from public.agent_keys k where k.id = p_key;
  if v_key.id is null or (v_key.user_id <> v_uid and not public.is_jolly_owner(v_key.jolly_id)) then
    raise exception 'agent key not found' using errcode = 'JM404';
  end if;
  update public.agent_keys set revoked_at = coalesce(revoked_at, now()) where id = p_key;
end;
$$;

-- Agent RPCs (service_role only; called by the `mcp` Edge Function) -----------------------------
-- p_key_hash is sha256 hex of the bearer key. A key grants nothing by itself: each call re-checks
-- the holder's live permission through _can_resolve_market_as.

create function public._agent_actor(p_key_hash text) returns public.agent_keys
language plpgsql security definer set search_path = '' as $$
declare
  v_key public.agent_keys;
begin
  select * into v_key from public.agent_keys k
  where k.key_hash = p_key_hash and k.revoked_at is null and k.expires_at > now();
  if v_key.id is null then
    raise exception 'invalid, revoked or expired agent key' using errcode = 'JM401';
  end if;
  -- Minute resolution is enough for "last used", and keeps reads from writing (and row-locking) every call.
  if v_key.last_used_at is null or v_key.last_used_at < now() - interval '1 minute' then
    update public.agent_keys set last_used_at = now() where id = v_key.id;
  end if;
  return v_key;
end;
$$;

-- Market summary shared by agent_list_markets and agent_get_market.
create function public._agent_market_json(p_market uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', mk.id,
    'title', mk.title,
    'description', mk.description,
    'close_time', mk.close_time,
    'created_at', mk.created_at,
    'b', mk.b,
    'creator', jsonb_build_object('id', p.id, 'display_name', coalesce(p.display_name, p.username)),
    'outcomes', (
      select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label, 'position', o.position, 'q', o.q)
                                order by o.position), '[]'::jsonb)
      from public.outcomes o where o.market_id = mk.id
    ),
    'evidence_count', (select count(*) from public.resolution_evidence e where e.market_id = mk.id)
  )
  from public.markets mk
  join public.profiles p on p.id = mk.creator_id
  where mk.id = p_market;
$$;

create function public.agent_whoami(p_key_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_key public.agent_keys := public._agent_actor(p_key_hash);
begin
  return (
    select jsonb_build_object(
      'key', jsonb_build_object('id', v_key.id, 'name', v_key.name, 'expires_at', v_key.expires_at),
      'jolly', jsonb_build_object('id', j.id, 'name', j.name),
      'user', jsonb_build_object('id', p.id, 'display_name', coalesce(p.display_name, p.username)),
      'is_owner', j.creator_id = v_key.user_id,
      'can_resolve_own_markets', public._can_resolve_own_in_jolly(v_key.jolly_id, v_key.user_id)
    )
    from public.jollies j, public.profiles p
    where j.id = v_key.jolly_id and p.id = v_key.user_id
  );
end;
$$;

create function public.agent_list_markets(p_key_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_key public.agent_keys := public._agent_actor(p_key_hash);
begin
  return (
    select coalesce(jsonb_agg(public._agent_market_json(mk.id) order by mk.close_time nulls last, mk.created_at), '[]'::jsonb)
    from public.markets mk
    where mk.jolly_id = v_key.jolly_id
      and mk.status = 'open'
      and public._can_resolve_market_as(mk.id, v_key.user_id)
  );
end;
$$;

create function public.agent_get_market(p_key_hash text, p_market uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_key public.agent_keys := public._agent_actor(p_key_hash);
  v_market public.markets;
begin
  select * into v_market from public.markets mk where mk.id = p_market and mk.jolly_id = v_key.jolly_id;
  if v_market.id is null then
    raise exception 'market not found' using errcode = 'JM404';
  end if;
  return public._agent_market_json(p_market) || jsonb_build_object(
    'status', v_market.status,
    'cancel_reason', v_market.cancel_reason,
    'can_resolve', public._can_resolve_market_as(p_market, v_key.user_id),
    'evidence', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', e.id, 'file_name', e.file_name, 'content_type', e.content_type, 'size_bytes', e.size_bytes,
        'sha256', e.sha256, 'source_url', e.source_url, 'created_at', e.created_at,
        'via_agent', e.agent_key_id is not null
      ) order by e.created_at), '[]'::jsonb)
      from public.resolution_evidence e where e.market_id = p_market
    ),
    'resolution', (
      select jsonb_build_object(
        'winning_outcome_id', r.winning_outcome_id, 'writeup_md', r.writeup_md, 'resolved_at', r.resolved_at,
        'resolved_by', r.resolved_by, 'via_agent', r.agent_key_id is not null
      )
      from public.resolutions r where r.market_id = p_market
    )
  );
end;
$$;

create function public.agent_add_evidence(
  p_key_hash text, p_market uuid, p_storage_path text, p_file_name text, p_content_type text,
  p_size_bytes integer, p_sha256 text, p_source_url text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_key public.agent_keys := public._agent_actor(p_key_hash);
begin
  if not exists (select 1 from public.markets mk where mk.id = p_market and mk.jolly_id = v_key.jolly_id) then
    raise exception 'market not found' using errcode = 'JM404';
  end if;
  return public._record_evidence(
    v_key.user_id, p_market, p_storage_path, p_file_name, p_content_type, p_size_bytes, p_sha256, p_source_url, v_key.id
  );
end;
$$;

-- Agents must show their work: at least one evidence item and a non-blank write-up.
create function public.agent_resolve_market(
  p_key_hash text, p_market uuid, p_winning_outcome uuid, p_writeup_md text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_key public.agent_keys := public._agent_actor(p_key_hash);
  v_status public.market_status;
begin
  select mk.status into v_status from public.markets mk where mk.id = p_market and mk.jolly_id = v_key.jolly_id;
  if v_status is null then
    raise exception 'market not found' using errcode = 'JM404';
  end if;
  -- Permission and state first, so a disarmed key or a settled market gets the real reason.
  if not public._can_resolve_market_as(p_market, v_key.user_id) then
    raise exception 'you cannot resolve this market' using errcode = 'JM403';
  end if;
  if v_status <> 'open' then
    raise exception 'market is already %', v_status using errcode = 'JM409';
  end if;
  if coalesce(btrim(p_writeup_md), '') = '' then
    raise exception 'a write-up is required' using errcode = 'JM400';
  end if;
  if not exists (select 1 from public.resolution_evidence e where e.market_id = p_market) then
    raise exception 'attach at least one piece of evidence before resolving' using errcode = 'JM409';
  end if;
  perform public._resolve_market(v_key.user_id, p_market, p_winning_outcome, p_writeup_md, v_key.id);
end;
$$;

-- Privileges ------------------------------------------------------------------------------------

revoke execute on function
  public._can_resolve_own_in_jolly(uuid, uuid), public._can_resolve_market_as(uuid, uuid),
  public.can_resolve_market(uuid), public.can_resolve_in_jolly(uuid),
  public.grant_market_maker(uuid, uuid, timestamptz, boolean),
  public._resolve_market(uuid, uuid, uuid, text, uuid),
  public.resolve_market(uuid, uuid, text), public.cancel_market(uuid, text),
  public._record_evidence(uuid, uuid, text, text, text, integer, text, text, uuid),
  public.add_resolution_evidence(uuid, text, text, text, integer, text),
  public.create_agent_key(uuid, text, timestamptz), public.revoke_agent_key(uuid),
  public._agent_actor(text), public._agent_market_json(uuid),
  public.agent_whoami(text), public.agent_list_markets(text), public.agent_get_market(text, uuid),
  public.agent_add_evidence(text, uuid, text, text, text, integer, text, text),
  public.agent_resolve_market(text, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function
  public.can_resolve_market(uuid), public.can_resolve_in_jolly(uuid),
  public.grant_market_maker(uuid, uuid, timestamptz, boolean),
  public.resolve_market(uuid, uuid, text), public.cancel_market(uuid, text),
  public.add_resolution_evidence(uuid, text, text, text, integer, text),
  public.create_agent_key(uuid, text, timestamptz), public.revoke_agent_key(uuid)
  to authenticated;
grant execute on function
  public.agent_whoami(text), public.agent_list_markets(text), public.agent_get_market(text, uuid),
  public.agent_add_evidence(text, uuid, text, text, text, integer, text, text),
  public.agent_resolve_market(text, uuid, uuid, text)
  to service_role;
