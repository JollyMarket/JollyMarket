import pg from "pg";

/**
 * Read-only Postgres access for independent verification. The session is forced read-only and
 * only SELECT / WITH statements are accepted, so a typo can never write to production.
 */
export class ReadOnlyDb {
  /** pg's client is single-flight; serialise queries issued in parallel by Promise.all. */
  private queue: Promise<unknown> = Promise.resolve();

  private constructor(private readonly client: pg.Client) {}

  static async connect(url: string): Promise<ReadOnlyDb> {
    const client = new pg.Client({ connectionString: url, application_name: "jollymarket-e2e (read-only)" });
    await client.connect();
    await client.query("set session characteristics as transaction read only");
    return new ReadOnlyDb(client);
  }

  async rows<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    if (!/^\s*(select|with)\b/i.test(sql)) throw new Error("ReadOnlyDb accepts SELECT statements only");
    const run = this.queue.then(async () => (await this.client.query(sql, params)).rows as T[]);
    this.queue = run.catch(() => undefined);
    return run;
  }

  async one<T>(sql: string, params: unknown[] = []): Promise<T> {
    const r = await this.rows<T>(sql, params);
    if (r.length !== 1) throw new Error(`expected 1 row, got ${r.length}`);
    return r[0];
  }

  async close() {
    await this.client.end();
  }
}

export interface AccountRow {
  id: string;
  kind: "user" | "treasury" | "market";
  owner_user_id: string | null;
  balance: number;
  ledger_sum: number;
  grant_sum: number;
}

export interface MemberRow {
  user_id: string;
  role: "owner" | "member";
  account_id: string;
  balance: number;
  username: string;
  display_name: string;
  invite_id: string | null;
}

export interface MarketRow {
  id: string;
  jolly_id: string;
  title: string;
  status: "open" | "resolved" | "cancelled";
  b: number;
  version: number;
  account_id: string;
  account_balance: number;
  creator_id: string;
  cancel_reason: string | null;
  created_at: Date;
  resolved_at: Date | null;
  cancelled_at: Date | null;
}

export interface OutcomeRow {
  id: string;
  label: string;
  position: number;
  q: number;
  initial_q: number;
}

export interface TradeRow {
  id: string;
  user_id: string;
  outcome_id: string;
  side: "buy" | "sell";
  qty: number;
  cost: number;
  price: number;
  counterparty_account_id: string;
  created_at: Date;
}

export interface LedgerRow {
  account_id: string;
  amount: number;
  type: "grant" | "trade" | "payout" | "refund" | "sweep";
  txn_id: string;
}

export interface PositionRow {
  user_id: string;
  outcome_id: string;
  shares: number;
  avg_cost: number;
}

export interface InviteRow {
  id: string;
  code: string;
  max_uses: number | null;
  use_count: number;
  expires_at: Date | null;
  revoked_at: Date | null;
}

/** Verification queries for one Jolly. numeric → float8 (cents are exact), bigint → int. */
export class JollyQueries {
  constructor(readonly db: ReadOnlyDb) {}

  jollyIdsByName(name: string) {
    return this.db.rows<{ id: string; name: string }>("select id, name from public.jollies where name = $1", [name]);
  }

  accounts(jollyId: string) {
    return this.db.rows<AccountRow>(
      `select a.id, a.kind, a.owner_user_id, a.balance::float8 as balance,
              coalesce((select sum(l.amount) from public.ledger_entries l where l.account_id = a.id), 0)::float8 as ledger_sum,
              coalesce((select sum(l.amount) from public.ledger_entries l where l.account_id = a.id and l.type = 'grant'), 0)::float8 as grant_sum
       from public.accounts a where a.jolly_id = $1`,
      [jollyId],
    );
  }

  /** Ledger transactions that aren't exactly two rows summing to zero. */
  async badTxns(jollyId: string): Promise<number> {
    const r = await this.db.one<{ n: number }>(
      `select count(*)::int as n from (
         select txn_id from public.ledger_entries where jolly_id = $1 group by txn_id having sum(amount) <> 0 or count(*) <> 2
       ) t`,
      [jollyId],
    );
    return r.n;
  }

  members(jollyId: string) {
    return this.db.rows<MemberRow>(
      `select m.user_id, m.role, m.account_id, a.balance::float8 as balance, p.username, p.display_name, m.invite_id
       from public.memberships m
       join public.accounts a on a.id = m.account_id
       join public.profiles p on p.id = m.user_id
       where m.jolly_id = $1 order by m.joined_at`,
      [jollyId],
    );
  }

  market(marketId: string) {
    return this.db.one<MarketRow>(
      `select mk.id, mk.jolly_id, mk.title, mk.status, mk.b, mk.version::int as version, mk.account_id,
              a.balance::float8 as account_balance, mk.creator_id, mk.cancel_reason, mk.created_at, mk.resolved_at, mk.cancelled_at
       from public.markets mk join public.accounts a on a.id = mk.account_id where mk.id = $1`,
      [marketId],
    );
  }

  outcomes(marketId: string) {
    return this.db.rows<OutcomeRow>(
      "select id, label, position, q, initial_q from public.outcomes where market_id = $1 order by position",
      [marketId],
    );
  }

  trades(marketId: string) {
    return this.db.rows<TradeRow>(
      `select id, user_id, outcome_id, side, qty, cost::float8 as cost, price, counterparty_account_id, created_at
       from public.trades where market_id = $1 order by created_at, id`,
      [marketId],
    );
  }

  ledgerByRef(refId: string, type?: LedgerRow["type"]) {
    return this.db.rows<LedgerRow>(
      `select account_id, amount::float8 as amount, type, txn_id from public.ledger_entries
       where ref_id = $1 and ($2::text is null or type::text = $2) order by id`,
      [refId, type ?? null],
    );
  }

  positions(marketId: string) {
    return this.db.rows<PositionRow>("select user_id, outcome_id, shares, avg_cost from public.positions where market_id = $1", [marketId]);
  }

  invites(jollyId: string) {
    return this.db.rows<InviteRow>(
      "select id, code, max_uses, use_count, expires_at, revoked_at from public.invites where jolly_id = $1 order by created_at",
      [jollyId],
    );
  }

  grants(jollyId: string, userId: string) {
    return this.db.rows<{ expires_at: Date | null; revoked_at: Date | null; granted_by: string; can_resolve: boolean }>(
      "select expires_at, revoked_at, granted_by, can_resolve from public.market_maker_grants where jolly_id = $1 and user_id = $2 order by created_at",
      [jollyId, userId],
    );
  }

  /** Exactly what `currentStandings` consumes (same columns the app's loader selects). */
  async standingsInput(jollyId: string) {
    const [jolly, members, markets, outcomes, positions] = await Promise.all([
      this.db.one<{ starting_balance: number }>("select starting_balance::float8 as starting_balance from public.jollies where id = $1", [jollyId]),
      this.members(jollyId),
      this.db.rows<{ id: string; b: number; status: "open" | "resolved" | "cancelled"; resolved_at: Date | null; cancelled_at: Date | null }>(
        "select id, b, status, resolved_at, cancelled_at from public.markets where jolly_id = $1",
        [jollyId],
      ),
      this.db.rows<{ id: string; market_id: string; position: number; q: number; initial_q: number }>(
        "select id, market_id, position, q, initial_q from public.outcomes where jolly_id = $1",
        [jollyId],
      ),
      this.db.rows<{ user_id: string; outcome_id: string; market_id: string; shares: number }>(
        "select user_id, outcome_id, market_id, shares from public.positions where jolly_id = $1 and shares > 0",
        [jollyId],
      ),
    ]);
    return {
      startingBalance: jolly.starting_balance,
      members: members.map((m) => ({
        userId: m.user_id,
        username: m.username,
        displayName: m.display_name,
        accountId: m.account_id,
        balance: m.balance,
      })),
      markets: markets.map((m) => ({
        id: m.id,
        b: m.b,
        status: m.status,
        resolved_at: m.resolved_at?.toISOString() ?? null,
        cancelled_at: m.cancelled_at?.toISOString() ?? null,
      })),
      outcomes,
      positions,
    };
  }

  /** Product events for the run's users and pinned anon ids, by name. */
  analyticsCounts(userIds: string[], anonIds: string[]) {
    return this.db.rows<{ name: string; n: number; anon_only: number }>(
      `select name, count(*)::int as n, count(*) filter (where user_id is null)::int as anon_only
       from public.analytics_events where user_id = any($1::uuid[]) or anon_id = any($2::text[]) group by name order by name`,
      [userIds, anonIds],
    );
  }

  analyticsEvents(userIds: string[], anonIds: string[], name: string) {
    return this.db.rows<{ props: Record<string, unknown>; user_id: string | null; anon_id: string | null }>(
      "select props, user_id, anon_id from public.analytics_events where (user_id = any($1::uuid[]) or anon_id = any($2::text[])) and name = $3 order by id",
      [userIds, anonIds, name],
    );
  }

  storageObjects(prefix: string) {
    return this.db.rows<{ name: string; size: number | null }>(
      "select name, (metadata->>'size')::int as size from storage.objects where bucket_id = 'evidence' and name like $1 || '%'",
      [prefix],
    );
  }
}
