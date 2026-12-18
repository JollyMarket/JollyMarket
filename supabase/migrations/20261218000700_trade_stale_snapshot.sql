-- apply_trade: the stale-quote error (JM409, hint stale_quote) now carries the market's current
-- version and outcome q's as JSON in DETAIL, so the trade Edge Function can re-quote straight away
-- instead of re-reading three tables per retry (docs/flows.md#trade, scripts/bench-trade-contention.mts).
-- Behaviour is otherwise unchanged; existing grants are kept by CREATE OR REPLACE.

create or replace function public.apply_trade(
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
    -- Hand back the market as it is now (we hold its row lock) so the caller can re-quote without
    -- re-reading. The outcomes are read in their own statement, so they are post-lock-wait fresh.
    raise exception 'market moved; re-quote' using errcode = 'JM409', hint = 'stale_quote',
      detail = (
        select json_build_object(
          'version', v_market.version,
          'outcomes', json_agg(json_build_object('id', o.id, 'q', o.q) order by o.position)
        )::text
        from public.outcomes o where o.market_id = p_market
      );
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
