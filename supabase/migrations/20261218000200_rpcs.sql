-- JollyMarket RPCs. Every token movement goes through public._transfer (double entry).
-- Error codes (SQLSTATE): JM400 bad input, JM401 unauthenticated, JM402 insufficient funds,
-- JM403 forbidden, JM404 not found, JM409 conflict (stale quote / wrong state), JM500 invariant.

-- Internal helpers --------------------------------------------------------------

create function public._require_uid() returns uuid
language plpgsql stable set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = 'JM401';
  end if;
  return v_uid;
end;
$$;

-- 10-char code from a 31-symbol alphabet (no 0/1/i/l/o), ~49 bits from gen_random_uuid's random bytes.
create function public._random_code() returns text
language sql volatile set search_path = '' as $$
  select string_agg(
    substr('abcdefghjkmnpqrstuvwxyz23456789', (get_byte(b, i) % 31) + 1, 1), '' order by i)
  from (select uuid_send(gen_random_uuid()) as b) u,
       unnest(array[0, 1, 2, 3, 4, 5, 10, 11, 12, 13]) as i;
$$;

create function public._transfer(
  p_jolly uuid, p_from uuid, p_to uuid, p_amount numeric, p_type public.ledger_type, p_ref uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_txn uuid := gen_random_uuid();
begin
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) then
    raise exception 'transfer amount must be a positive whole number of cents, got %', p_amount
      using errcode = 'JM500';
  end if;
  update public.accounts set balance = balance - p_amount where id = p_from and jolly_id = p_jolly;
  if not found then
    raise exception 'source account % not in jolly %', p_from, p_jolly using errcode = 'JM500';
  end if;
  update public.accounts set balance = balance + p_amount where id = p_to and jolly_id = p_jolly;
  if not found then
    raise exception 'target account % not in jolly %', p_to, p_jolly using errcode = 'JM500';
  end if;
  insert into public.ledger_entries (jolly_id, txn_id, account_id, amount, type, ref_id)
  values (p_jolly, v_txn, p_from, -p_amount, p_type, p_ref),
         (p_jolly, v_txn, p_to, p_amount, p_type, p_ref);
end;
$$;

-- Moves a market account's whole balance to/from the treasury so it settles to 0 (ADR-002).
create function public._sweep_market(p_market uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_jolly uuid;
  v_account uuid;
  v_treasury uuid;
  v_balance numeric;
begin
  select mk.jolly_id, mk.account_id into v_jolly, v_account from public.markets mk where mk.id = p_market;
  select a.id into v_treasury from public.accounts a where a.jolly_id = v_jolly and a.kind = 'treasury';
  select a.balance into v_balance from public.accounts a where a.id = v_account;
  if v_balance > 0 then
    perform public._transfer(v_jolly, v_account, v_treasury, v_balance, 'sweep', p_market);
  elsif v_balance < 0 then
    perform public._transfer(v_jolly, v_treasury, v_account, -v_balance, 'sweep', p_market);
  end if;
end;
$$;

-- Creates the membership + user account and seeds it from the treasury.
create function public._add_member(p_jolly uuid, p_user uuid, p_role public.member_role, p_invite uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_account uuid;
  v_treasury uuid;
  v_start numeric;
begin
  select j.starting_balance into v_start from public.jollies j where j.id = p_jolly;
  select a.id into v_treasury from public.accounts a where a.jolly_id = p_jolly and a.kind = 'treasury';
  insert into public.accounts (jolly_id, kind, owner_user_id) values (p_jolly, 'user', p_user)
    returning id into v_account;
  insert into public.memberships (jolly_id, user_id, role, account_id, invite_id)
    values (p_jolly, p_user, p_role, v_account, p_invite);
  perform public._transfer(p_jolly, v_treasury, v_account, v_start, 'grant', p_jolly);
end;
$$;

-- Profiles ---------------------------------------------------------------------

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_base text;
  v_username text;
  v_requested text := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
begin
  if v_requested ~ '^[a-z0-9_]{3,24}$'
     and not exists (select 1 from public.profiles p where p.username = v_requested) then
    v_username := v_requested;
  else
    v_base := left(regexp_replace(lower(split_part(coalesce(new.email, ''), '@', 1)), '[^a-z0-9_]', '', 'g'), 18);
    if char_length(v_base) < 3 then
      v_base := 'player';
    end if;
    v_username := v_base;
    while exists (select 1 from public.profiles p where p.username = v_username) loop
      v_username := v_base || '_' || lpad((floor(random() * 10000))::int::text, 4, '0');
    end loop;
  end if;
  -- The exists-check above can race a concurrent signup; on collision retry with a fresh suffix.
  for attempt in 1 .. 5 loop
    begin
      insert into public.profiles (id, username, display_name)
      values (
        new.id,
        v_username,
        left(nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name', '')), ''), 60)
      );
      return new;
    exception when unique_violation then
      v_username := left(coalesce(v_base, v_username), 18) || '_' || lpad((floor(random() * 10000))::int::text, 4, '0');
    end;
  end loop;
  raise exception 'could not allocate a username' using errcode = 'JM500';
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Jollies ----------------------------------------------------------------------

create function public.create_jolly(p_name text, p_description text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public._require_uid();
  v_jolly uuid;
begin
  insert into public.jollies (name, description, creator_id)
  values (btrim(p_name), nullif(btrim(p_description), ''), v_uid)
  returning id into v_jolly;
  insert into public.accounts (jolly_id, kind) values (v_jolly, 'treasury');
  perform public._add_member(v_jolly, v_uid, 'owner', null);
  return v_jolly;
end;
$$;

-- Invites ----------------------------------------------------------------------

create function public.create_invite(p_jolly uuid, p_expires_at timestamptz default null, p_max_uses integer default null)
returns public.invites
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public._require_uid();
  v_invite public.invites;
begin
  if not public.is_jolly_owner(p_jolly) then
    raise exception 'only the jolly creator can invite' using errcode = 'JM403';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'expiry must be in the future' using errcode = 'JM400';
  end if;
  insert into public.invites (jolly_id, code, created_by, expires_at, max_uses)
  values (p_jolly, public._random_code(), v_uid, p_expires_at, p_max_uses)
  returning * into v_invite;
  return v_invite;
end;
$$;

create function public.revoke_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_jolly uuid;
begin
  perform public._require_uid();
  select i.jolly_id into v_jolly from public.invites i where i.id = p_invite;
  if v_jolly is null or not public.is_jolly_owner(v_jolly) then
    raise exception 'invite not found' using errcode = 'JM404';
  end if;
  update public.invites set revoked_at = coalesce(revoked_at, now()) where id = p_invite;
end;
$$;

-- Public (anon) lookup used by /invite/[code]. Reveals only the Jolly name for a valid code.
create function public.invite_preview(p_code text)
returns table (jolly_name text, inviter text, member_count integer, is_valid boolean, already_member boolean)
language sql stable security definer set search_path = '' as $$
  select j.name,
         coalesce(p.display_name, p.username),
         (select count(*)::int from public.memberships m where m.jolly_id = j.id),
         (i.revoked_at is null
           and (i.expires_at is null or i.expires_at > now())
           and (i.max_uses is null or i.use_count < i.max_uses)
           and (select count(*) from public.memberships m where m.jolly_id = j.id) < j.member_cap),
         exists (select 1 from public.memberships m where m.jolly_id = j.id and m.user_id = (select auth.uid()))
  from public.invites i
  join public.jollies j on j.id = i.jolly_id
  join public.profiles p on p.id = i.created_by
  where i.code = lower(btrim(p_code));
$$;

create function public.accept_invite(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public._require_uid();
  v_invite public.invites;
  v_cap integer;
  v_members integer;
begin
  select * into v_invite from public.invites i where i.code = lower(btrim(p_code)) for update;
  if v_invite.id is null then
    raise exception 'invite not found' using errcode = 'JM404';
  end if;
  if exists (select 1 from public.memberships m where m.jolly_id = v_invite.jolly_id and m.user_id = v_uid) then
    return v_invite.jolly_id;
  end if;
  if v_invite.revoked_at is not null
     or (v_invite.expires_at is not null and v_invite.expires_at <= now())
     or (v_invite.max_uses is not null and v_invite.use_count >= v_invite.max_uses) then
    raise exception 'invite is no longer valid' using errcode = 'JM409';
  end if;
  -- Lock the jolly row so concurrent joins can't overshoot the cap, then re-check membership:
  -- the same user may be racing through a second invite code for this Jolly.
  select j.member_cap into v_cap from public.jollies j where j.id = v_invite.jolly_id for update;
  if exists (select 1 from public.memberships m where m.jolly_id = v_invite.jolly_id and m.user_id = v_uid) then
    return v_invite.jolly_id;
  end if;
  select count(*) into v_members from public.memberships m where m.jolly_id = v_invite.jolly_id;
  if v_members >= v_cap then
    raise exception 'this jolly is full' using errcode = 'JM409';
  end if;
  perform public._add_member(v_invite.jolly_id, v_uid, 'member', v_invite.id);
  update public.invites set use_count = use_count + 1 where id = v_invite.id;
  return v_invite.jolly_id;
end;
$$;

-- Market makers ----------------------------------------------------------------

create function public.grant_market_maker(p_jolly uuid, p_user uuid, p_expires_at timestamptz default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public._require_uid();
  v_grant uuid;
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
  -- One live grant per user: revoke any existing before issuing the new one.
  update public.market_maker_grants set revoked_at = now()
  where jolly_id = p_jolly and user_id = p_user and revoked_at is null;
  insert into public.market_maker_grants (jolly_id, user_id, granted_by, expires_at)
  values (p_jolly, p_user, v_uid, p_expires_at)
  returning id into v_grant;
  return v_grant;
end;
$$;

create function public.revoke_market_maker(p_jolly uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._require_uid();
  if not public.is_jolly_owner(p_jolly) then
    raise exception 'only the jolly creator can revoke market makers' using errcode = 'JM403';
  end if;
  update public.market_maker_grants set revoked_at = now()
  where jolly_id = p_jolly and user_id = p_user and revoked_at is null;
end;
$$;

-- Markets ----------------------------------------------------------------------

create function public.create_market(
  p_jolly uuid,
  p_title text,
  p_description text default '',
  p_outcomes text[] default array['Yes', 'No'],
  p_close_time timestamptz default null,
  p_initial_yes_price double precision default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public._require_uid();
  v_b double precision;
  v_account uuid;
  v_market uuid;
  v_labels text[];
  v_q0 double precision;
  i integer;
begin
  if not public.is_market_maker(p_jolly, v_uid) then
    raise exception 'you are not a market maker in this jolly' using errcode = 'JM403';
  end if;
  select array_agg(btrim(l) order by ord) into v_labels
  from unnest(p_outcomes) with ordinality as t(l, ord);
  if coalesce(array_length(v_labels, 1), 0) not between 2 and 10 then
    raise exception 'a market needs 2 to 10 outcomes' using errcode = 'JM400';
  end if;
  if (select count(distinct lower(l)) from unnest(v_labels) l) <> array_length(v_labels, 1) then
    raise exception 'outcome labels must be distinct' using errcode = 'JM400';
  end if;
  if p_close_time is not null and p_close_time <= now() then
    raise exception 'close time must be in the future' using errcode = 'JM400';
  end if;
  if p_initial_yes_price is not null
     and (array_length(v_labels, 1) <> 2 or p_initial_yes_price < 0.01 or p_initial_yes_price > 0.99) then
    raise exception 'an opening price must be between 0.01 and 0.99 and only applies to binary markets'
      using errcode = 'JM400';
  end if;

  select j.default_b into v_b from public.jollies j where j.id = p_jolly;
  insert into public.accounts (jolly_id, kind) values (p_jolly, 'market') returning id into v_account;
  insert into public.markets (jolly_id, creator_id, title, description, b, account_id, close_time)
  values (p_jolly, v_uid, btrim(p_title), coalesce(p_description, ''), v_b, v_account, p_close_time)
  returning id into v_market;

  for i in 1 .. array_length(v_labels, 1) loop
    -- Opening-price override (PRD §5): q_yes = b·ln(p/(1−p)), q_no = 0. Mirrors lmsr.initialQ.
    v_q0 := case when i = 1 and p_initial_yes_price is not null
                 then v_b * ln(p_initial_yes_price / (1 - p_initial_yes_price)) else 0 end;
    insert into public.outcomes (market_id, jolly_id, label, position, q, initial_q)
    values (v_market, p_jolly, v_labels[i], i - 1, v_q0, v_q0);
  end loop;
  return v_market;
end;
$$;

-- Trading (service_role only; called by the `trade` Edge Function) ---------------

-- Applies a trade the Edge Function priced with lmsr.ts against markets.version = p_expected_version.
create function public.apply_trade(
  p_user uuid,
  p_market uuid,
  p_outcome uuid,
  p_side public.trade_side,
  p_shares double precision,
  p_tokens numeric,
  p_expected_version bigint
) returns public.trades
language plpgsql security definer set search_path = '' as $$
declare
  v_market public.markets;
  v_user_account uuid;
  v_balance numeric;
  v_pos_shares double precision;
  v_trade_id uuid := gen_random_uuid();
  v_trade public.trades;
begin
  select * into v_market from public.markets mk where mk.id = p_market for update;
  if v_market.id is null then
    raise exception 'market not found' using errcode = 'JM404';
  end if;
  if v_market.status <> 'open' or (v_market.close_time is not null and v_market.close_time <= now()) then
    raise exception 'market is closed for trading' using errcode = 'JM409';
  end if;
  if v_market.version <> p_expected_version then
    raise exception 'market moved; re-quote' using errcode = 'JM409', hint = 'stale_quote';
  end if;
  if not exists (select 1 from public.outcomes o where o.id = p_outcome and o.market_id = p_market) then
    raise exception 'outcome not in market' using errcode = 'JM404';
  end if;
  select m.account_id into v_user_account
  from public.memberships m where m.jolly_id = v_market.jolly_id and m.user_id = p_user;
  if v_user_account is null then
    raise exception 'not a member of this jolly' using errcode = 'JM403';
  end if;
  -- Postgres orders NaN above every number, so the upper bounds also reject NaN/Infinity.
  if p_shares is null or p_shares <= 0 or p_shares > 1e9 then
    raise exception 'shares must be positive' using errcode = 'JM400';
  end if;
  if p_tokens is null or p_tokens <= 0 or p_tokens > 1e9 or p_tokens <> round(p_tokens, 2) then
    raise exception 'token amount must be a positive whole number of cents' using errcode = 'JM400';
  end if;
  -- Sanity bound independent of the curve: every price is in (0, 1), so tokens < shares.
  if p_tokens >= p_shares then
    raise exception 'quote outside price bounds' using errcode = 'JM400';
  end if;

  if p_side = 'buy' then
    select a.balance into v_balance from public.accounts a where a.id = v_user_account for update;
    if v_balance < p_tokens then
      raise exception 'insufficient balance' using errcode = 'JM402';
    end if;
    perform public._transfer(v_market.jolly_id, v_user_account, v_market.account_id, p_tokens, 'trade', v_trade_id);
    update public.outcomes set q = q + p_shares where id = p_outcome;
    insert into public.positions (user_id, outcome_id, market_id, jolly_id, shares, avg_cost)
    values (p_user, p_outcome, p_market, v_market.jolly_id, p_shares, p_tokens / p_shares)
    on conflict (user_id, outcome_id) do update
      set avg_cost = (public.positions.avg_cost * public.positions.shares + p_tokens) / (public.positions.shares + p_shares),
          shares = public.positions.shares + p_shares,
          updated_at = now();
  else
    select ps.shares into v_pos_shares
    from public.positions ps where ps.user_id = p_user and ps.outcome_id = p_outcome for update;
    if coalesce(v_pos_shares, 0) < p_shares - 1e-9 then
      raise exception 'you do not hold that many shares' using errcode = 'JM409';
    end if;
    perform public._transfer(v_market.jolly_id, v_market.account_id, v_user_account, p_tokens, 'trade', v_trade_id);
    update public.outcomes set q = q - p_shares where id = p_outcome;
    update public.positions
      set shares = greatest(shares - p_shares, 0),
          avg_cost = case when shares - p_shares <= 1e-9 then 0 else avg_cost end,
          updated_at = now()
      where user_id = p_user and outcome_id = p_outcome;
  end if;

  update public.markets set version = version + 1 where id = p_market;
  insert into public.trades (id, jolly_id, market_id, outcome_id, user_id, side, qty, cost, price, counterparty_account_id)
  values (v_trade_id, v_market.jolly_id, p_market, p_outcome, p_user, p_side, p_shares,
          case when p_side = 'buy' then p_tokens else -p_tokens end,
          (p_tokens / p_shares)::double precision, v_market.account_id)
  returning * into v_trade;
  return v_trade;
end;
$$;

-- Resolution & cancellation ----------------------------------------------------

create function public.resolve_market(p_market uuid, p_winning_outcome uuid, p_writeup_md text default '')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public._require_uid();
  v_market public.markets;
  v_pos record;
  v_payout numeric;
begin
  select * into v_market from public.markets mk where mk.id = p_market for update;
  if v_market.id is null or not public.is_member(v_market.jolly_id) then
    raise exception 'market not found' using errcode = 'JM404';
  end if;
  if not public.can_resolve_market(p_market) then
    raise exception 'only the jolly creator or the market author can resolve' using errcode = 'JM403';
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
  -- Losing positions also go to zero: every position is worthless once resolved (they are already
  -- unmarkable in the UI; zeroing them keeps the "Your position" block honest).
  update public.positions set shares = 0, updated_at = now()
  where market_id = p_market and shares > 0;

  perform public._sweep_market(p_market);
  insert into public.resolutions (market_id, jolly_id, winning_outcome_id, resolved_by, writeup_md)
  values (p_market, v_market.jolly_id, p_winning_outcome, v_uid, coalesce(p_writeup_md, ''));
  update public.markets set status = 'resolved', resolved_at = now(), version = version + 1 where id = p_market;
end;
$$;

create function public.cancel_market(p_market uuid, p_reason text default '') returns void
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
    raise exception 'only the jolly creator or the market author can cancel' using errcode = 'JM403';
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

create function public.add_resolution_evidence(
  p_market uuid, p_storage_path text, p_file_name text, p_content_type text, p_size_bytes integer, p_sha256 text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public._require_uid();
  v_jolly uuid;
  v_id uuid;
begin
  select mk.jolly_id into v_jolly from public.markets mk where mk.id = p_market;
  if v_jolly is null or not public.can_resolve_market(p_market) then
    raise exception 'only the jolly creator or the market author can attach evidence' using errcode = 'JM403';
  end if;
  if p_storage_path not like v_jolly::text || '/' || p_market::text || '/%' then
    raise exception 'evidence must live under %/%/', v_jolly, p_market using errcode = 'JM400';
  end if;
  insert into public.resolution_evidence (jolly_id, market_id, storage_path, file_name, content_type, size_bytes, sha256, uploaded_by)
  values (v_jolly, p_market, p_storage_path, p_file_name, p_content_type, p_size_bytes, lower(p_sha256), v_uid)
  returning id into v_id;
  return v_id;
end;
$$;

-- Privileges -------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.is_member(uuid), public.is_jolly_owner(uuid), public.shares_jolly_with(uuid),
  public.is_market_maker(uuid, uuid), public.can_resolve_market(uuid),
  public.create_jolly(text, text),
  public.create_invite(uuid, timestamptz, integer), public.revoke_invite(uuid),
  public.accept_invite(text),
  public.grant_market_maker(uuid, uuid, timestamptz), public.revoke_market_maker(uuid, uuid),
  public.create_market(uuid, text, text, text[], timestamptz, double precision),
  public.resolve_market(uuid, uuid, text), public.cancel_market(uuid, text),
  public.add_resolution_evidence(uuid, text, text, text, integer, text)
  to authenticated;
grant execute on function public.invite_preview(text) to anon, authenticated;
grant execute on function public.apply_trade(uuid, uuid, uuid, public.trade_side, double precision, numeric, bigint)
  to service_role;
