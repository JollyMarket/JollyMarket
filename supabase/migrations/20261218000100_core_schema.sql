-- JollyMarket core schema. See docs/data-model.md and PLAN.md ADR-001/002/005.
-- Writes happen only through SECURITY DEFINER RPCs (next migration); clients get SELECT under RLS.

create type public.account_kind as enum ('user', 'treasury', 'market');
create type public.member_role as enum ('owner', 'member');
create type public.market_status as enum ('open', 'resolved', 'cancelled');
create type public.trade_side as enum ('buy', 'sell');
create type public.ledger_type as enum ('grant', 'trade', 'payout', 'refund', 'sweep');

-- Identity ------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text check (char_length(display_name) <= 60),
  created_at timestamptz not null default now()
);

-- Tenancy -------------------------------------------------------------------

create table public.jollies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  description text check (char_length(description) <= 500),
  creator_id uuid not null references public.profiles (id),
  starting_balance numeric(14, 2) not null default 100 check (starting_balance > 0),
  -- Liquidity copied onto each market at creation; must equal DEFAULT_B in lmsr.ts.
  default_b double precision not null default 25 check (default_b > 0),
  member_cap integer not null default 20 check (member_cap between 2 and 200),
  created_at timestamptz not null default now()
);

-- Money ---------------------------------------------------------------------

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  jolly_id uuid not null references public.jollies (id) on delete cascade,
  kind public.account_kind not null,
  owner_user_id uuid references public.profiles (id),
  balance numeric(14, 2) not null default 0,
  created_at timestamptz not null default now(),
  constraint accounts_owner_matches_kind check ((kind = 'user') = (owner_user_id is not null)),
  constraint accounts_user_non_negative check (kind <> 'user' or balance >= 0)
);
create unique index accounts_one_treasury_per_jolly on public.accounts (jolly_id) where kind = 'treasury';
create unique index accounts_one_user_account_per_jolly on public.accounts (jolly_id, owner_user_id) where kind = 'user';

create table public.memberships (
  jolly_id uuid not null references public.jollies (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null default 'member',
  account_id uuid not null unique references public.accounts (id),
  invite_id uuid,
  joined_at timestamptz not null default now(),
  primary key (jolly_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

create table public.market_maker_grants (
  id uuid primary key default gen_random_uuid(),
  jolly_id uuid not null,
  user_id uuid not null,
  granted_by uuid not null references public.profiles (id),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (jolly_id, user_id) references public.memberships (jolly_id, user_id) on delete cascade
);
create index market_maker_grants_lookup on public.market_maker_grants (jolly_id, user_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  jolly_id uuid not null references public.jollies (id) on delete cascade,
  code text not null unique,
  created_by uuid not null references public.profiles (id),
  expires_at timestamptz,
  max_uses integer check (max_uses is null or max_uses > 0),
  use_count integer not null default 0,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index invites_jolly_idx on public.invites (jolly_id);

alter table public.memberships
  add constraint memberships_invite_fk foreign key (invite_id) references public.invites (id) on delete set null;

-- Markets -------------------------------------------------------------------

create table public.markets (
  id uuid primary key default gen_random_uuid(),
  jolly_id uuid not null references public.jollies (id) on delete cascade,
  creator_id uuid not null references public.profiles (id),
  title text not null check (char_length(btrim(title)) between 3 and 140),
  description text not null default '' check (char_length(description) <= 5000),
  status public.market_status not null default 'open',
  -- Materialized at creation (never NULL) so b can't drift if the default changes. ADR-010.
  b double precision not null check (b > 0),
  account_id uuid not null unique references public.accounts (id),
  close_time timestamptz,
  -- Bumped on every q change; the trade Edge Function quotes against it (optimistic concurrency).
  version bigint not null default 0,
  cancel_reason text check (char_length(cancel_reason) <= 2000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  cancelled_at timestamptz
);
create index markets_jolly_idx on public.markets (jolly_id, created_at desc);

create table public.outcomes (
  id uuid primary key default gen_random_uuid(),
  market_id uuid not null references public.markets (id) on delete cascade,
  jolly_id uuid not null references public.jollies (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 60),
  position smallint not null check (position >= 0),
  -- Outstanding shares sold by the market maker. Exact; never rounded (PRD §7). Price is derived.
  q double precision not null default 0,
  initial_q double precision not null default 0,
  unique (market_id, position),
  unique (market_id, label)
);
create index outcomes_jolly_idx on public.outcomes (jolly_id);

create table public.positions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  outcome_id uuid not null references public.outcomes (id) on delete cascade,
  market_id uuid not null references public.markets (id) on delete cascade,
  jolly_id uuid not null references public.jollies (id) on delete cascade,
  shares double precision not null default 0 check (shares >= 0),
  avg_cost double precision not null default 0 check (avg_cost >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, outcome_id)
);
create index positions_market_idx on public.positions (market_id);
create index positions_jolly_user_idx on public.positions (jolly_id, user_id);

create table public.trades (
  id uuid primary key default gen_random_uuid(),
  jolly_id uuid not null references public.jollies (id) on delete cascade,
  market_id uuid not null references public.markets (id) on delete cascade,
  outcome_id uuid not null references public.outcomes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  side public.trade_side not null,
  qty double precision not null check (qty > 0),
  -- Signed from the trader's view: positive = paid (buy), negative = received (sell).
  cost numeric(14, 2) not null,
  price double precision not null,
  counterparty_account_id uuid not null references public.accounts (id),
  created_at timestamptz not null default now(),
  constraint trades_cost_sign check ((side = 'buy' and cost > 0) or (side = 'sell' and cost < 0))
);
create index trades_market_idx on public.trades (market_id, created_at);
create index trades_jolly_idx on public.trades (jolly_id, created_at desc);

create table public.resolutions (
  market_id uuid primary key references public.markets (id) on delete cascade,
  jolly_id uuid not null references public.jollies (id) on delete cascade,
  winning_outcome_id uuid not null references public.outcomes (id),
  resolved_by uuid not null references public.profiles (id),
  writeup_md text not null default '' check (char_length(writeup_md) <= 20000),
  resolved_at timestamptz not null default now()
);

create table public.resolution_evidence (
  id uuid primary key default gen_random_uuid(),
  jolly_id uuid not null references public.jollies (id) on delete cascade,
  market_id uuid not null references public.markets (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 200),
  content_type text not null,
  size_bytes integer not null check (size_bytes > 0),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  uploaded_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);
create index resolution_evidence_market_idx on public.resolution_evidence (market_id);

-- Append-only ledger. Each movement is two rows sharing txn_id and summing to zero.
-- FKs restrict (not cascade): a Jolly or account with ledger history cannot be deleted.
create table public.ledger_entries (
  id bigint generated always as identity primary key,
  jolly_id uuid not null references public.jollies (id) on delete restrict,
  txn_id uuid not null,
  account_id uuid not null references public.accounts (id) on delete restrict,
  amount numeric(14, 2) not null check (amount <> 0),
  type public.ledger_type not null,
  ref_id uuid,
  created_at timestamptz not null default now()
);
create index ledger_entries_account_idx on public.ledger_entries (account_id, id);
create index ledger_entries_txn_idx on public.ledger_entries (txn_id);

create function public.ledger_reject_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'ledger_entries is append-only' using errcode = 'JM403';
end;
$$;

create trigger ledger_entries_append_only
  before update or delete on public.ledger_entries
  for each row execute function public.ledger_reject_mutation();

-- Deferred check: every txn nets to zero at commit (double-entry invariant).
-- SECURITY DEFINER: deferred triggers fire at commit as the session role, which RLS would filter.
create function public.ledger_check_balanced() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select sum(amount) from public.ledger_entries where txn_id = new.txn_id) <> 0 then
    raise exception 'ledger txn % does not balance', new.txn_id using errcode = 'JM500';
  end if;
  return null;
end;
$$;

create constraint trigger ledger_entries_balanced
  after insert on public.ledger_entries
  deferrable initially deferred
  for each row execute function public.ledger_check_balanced();

-- Access helpers (SECURITY DEFINER so RLS policies don't recurse) -------------

create function public.is_member(p_jolly uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.jolly_id = p_jolly and m.user_id = (select auth.uid())
  );
$$;

create function public.is_jolly_owner(p_jolly uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.jollies j
    where j.id = p_jolly and j.creator_id = (select auth.uid())
  );
$$;

create function public.shares_jolly_with(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user = (select auth.uid()) or exists (
    select 1
    from public.memberships mine
    join public.memberships theirs on theirs.jolly_id = mine.jolly_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user
  );
$$;

create function public.is_market_maker(p_jolly uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.jollies j where j.id = p_jolly and j.creator_id = p_user)
    or exists (
      select 1 from public.market_maker_grants g
      where g.jolly_id = p_jolly and g.user_id = p_user
        and g.revoked_at is null
        and (g.expires_at is null or g.expires_at > now())
    );
$$;

create function public.can_resolve_market(p_market uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.markets mk
    join public.jollies j on j.id = mk.jolly_id
    where mk.id = p_market
      and (select auth.uid()) in (mk.creator_id, j.creator_id)
  );
$$;

-- Row-level security ----------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.jollies enable row level security;
alter table public.accounts enable row level security;
alter table public.memberships enable row level security;
alter table public.market_maker_grants enable row level security;
alter table public.invites enable row level security;
alter table public.markets enable row level security;
alter table public.outcomes enable row level security;
alter table public.positions enable row level security;
alter table public.trades enable row level security;
alter table public.resolutions enable row level security;
alter table public.resolution_evidence enable row level security;
alter table public.ledger_entries enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (public.shares_jolly_with(id));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy jollies_select on public.jollies for select to authenticated using (public.is_member(id));
create policy accounts_select on public.accounts for select to authenticated using (public.is_member(jolly_id));
create policy memberships_select on public.memberships for select to authenticated using (public.is_member(jolly_id));
create policy grants_select on public.market_maker_grants for select to authenticated using (public.is_member(jolly_id));
create policy invites_select on public.invites for select to authenticated using (public.is_jolly_owner(jolly_id));
create policy markets_select on public.markets for select to authenticated using (public.is_member(jolly_id));
create policy outcomes_select on public.outcomes for select to authenticated using (public.is_member(jolly_id));
create policy positions_select on public.positions for select to authenticated using (public.is_member(jolly_id));
create policy trades_select on public.trades for select to authenticated using (public.is_member(jolly_id));
create policy resolutions_select on public.resolutions for select to authenticated using (public.is_member(jolly_id));
create policy evidence_select on public.resolution_evidence for select to authenticated using (public.is_member(jolly_id));
create policy ledger_select on public.ledger_entries for select to authenticated using (public.is_member(jolly_id));

-- Privileges: explicit, independent of platform defaults.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant update (username, display_name) on public.profiles to authenticated;
grant all on all tables in schema public to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_member(uuid), public.is_jolly_owner(uuid), public.shares_jolly_with(uuid),
  public.is_market_maker(uuid, uuid), public.can_resolve_market(uuid) to authenticated;
