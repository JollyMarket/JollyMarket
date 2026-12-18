import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { adminClient, auditRun, cleanupRun, type AuditRow, type CleanupResult } from "./admin";
import type { ReadOnlyDb } from "./db";
import type { Config } from "./env";
import type { Harness } from "./harness";
import { JOLLY_PREFIX, jollyName, randomPassword } from "./ids";

/**
 * Shared pieces for the API-level synthetic runs (`b-sweep.ts`, `stress.ts`): N synthetic members in
 * one `[E2E] <runId>` Jolly, markets with a chosen `b`, trades through the real `trade` Edge Function,
 * generic money/position invariants, and the cleanup + audit steps.
 *
 * `b` and the starting balance have no app-level setter (a market copies `jollies.default_b` when
 * created; members get `jollies.starting_balance` when they join), so the service role sets both on
 * the synthetic Jolly. That is the only service-role write besides the purge RPCs, and `setJolly`
 * refuses anything that isn't an `[E2E] …` Jolly.
 */

export interface Member {
  label: string;
  id: string;
  client: SupabaseClient;
  token: string;
}

export interface MarketFx {
  id: string;
  b: number;
  outcomeIds: string[];
  labels: string[];
}

export interface TradeResult {
  status: number;
  ms: number;
  tokens?: number;
  shares?: number;
  pricesAfter?: number[];
  code?: string;
  error?: string;
}

export const cents = (x: number) => Math.round(x * 100) / 100;

export class Fixture {
  readonly admin: SupabaseClient;
  jollyId = "";
  members: Member[] = [];
  readonly markets: MarketFx[] = [];

  constructor(
    readonly cfg: Config,
    readonly db: ReadOnlyDb,
    readonly runId: string,
  ) {
    this.admin = adminClient(cfg);
  }

  get owner(): Member {
    return this.members[0];
  }

  userIds(): string[] {
    return this.members.map((m) => m.id);
  }

  /** Signs up `n` members `u01…` (`e2e+<runId>-uNN@jollymarket.fyi`); the first creates the Jolly. */
  async setup(n: number, opts: { startingBalance?: number } = {}): Promise<void> {
    for (let i = 1; i <= n; i++) {
      const label = `u${String(i).padStart(2, "0")}`;
      const client = createClient(this.cfg.supabaseUrl, this.cfg.publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      const email = `e2e+${this.runId}-${label}@jollymarket.fyi`;
      const password = randomPassword();
      // Supabase Auth limits sign-ups/sign-ins per IP per 5 minutes; back off instead of aborting the run.
      let signUp = await client.auth.signUp({ email, password, options: { data: { username: `e2e_${this.runId.slice(-4)}_${label}` } } });
      for (let wait = 0; wait < 8 && /rate limit/i.test(signUp.error?.message ?? ""); wait++) {
        console.error(`auth rate limit at ${label}; waiting 30 s`);
        await new Promise((r) => setTimeout(r, 30_000));
        signUp = await client.auth.signUp({ email, password, options: { data: { username: `e2e_${this.runId.slice(-4)}_${label}` } } });
      }
      const { data, error } = signUp;
      if (error || !data.user) throw new Error(`signUp ${label}: ${error?.message}`);
      const session = data.session ?? (await client.auth.signInWithPassword({ email, password })).data.session;
      if (!session) throw new Error(`no session for ${label}`);
      this.members.push({ label, id: data.user.id, client, token: session.access_token });
    }
    const jolly = await this.owner.client.rpc("create_jolly", { p_name: jollyName(this.runId), p_description: `Synthetic run ${this.runId} — safe to purge.` });
    if (jolly.error) throw new Error(`create_jolly: ${jolly.error.message}`);
    this.jollyId = String(jolly.data);
    if (opts.startingBalance !== undefined) await this.setJolly({ starting_balance: opts.startingBalance });
    const invite = await this.owner.client.rpc("create_invite", { p_jolly: this.jollyId, p_expires_at: null, p_max_uses: null });
    if (invite.error) throw new Error(`create_invite: ${invite.error.message}`);
    const code = String(invite.data.code);
    for (const m of this.members.slice(1)) {
      const r = await m.client.rpc("accept_invite", { p_code: code });
      if (r.error) throw new Error(`accept_invite ${m.label}: ${r.error.message}`);
    }
  }

  async setJolly(patch: { default_b?: number; starting_balance?: number }): Promise<void> {
    const row = await this.db.one<{ name: string }>("select name from public.jollies where id = $1", [this.jollyId]);
    if (!row.name.startsWith(JOLLY_PREFIX)) throw new Error("refusing to modify a non-synthetic jolly");
    const { error } = await this.admin.from("jollies").update(patch).eq("id", this.jollyId);
    if (error) throw new Error(`set ${Object.keys(patch).join(",")}: ${error.message}`);
  }

  /** Creates a market through the real RPC with liquidity `b` (set on the synthetic Jolly first). */
  async createMarket(b: number, title: string, labels: string[] = ["Yes", "No"]): Promise<MarketFx> {
    await this.setJolly({ default_b: b });
    const r = await this.owner.client.rpc("create_market", {
      p_jolly: this.jollyId,
      p_title: title,
      p_description: "Synthetic liquidity/stress market.",
      p_outcomes: labels,
      p_close_time: null,
      p_initial_yes_price: null,
    });
    if (r.error) throw new Error(`create_market b=${b}: ${r.error.message}`);
    const outs = await this.db.rows<{ id: string }>("select id from public.outcomes where market_id = $1 order by position", [r.data]);
    const stored = await this.db.one<{ b: number }>("select b from public.markets where id = $1", [r.data]);
    if (stored.b !== b) throw new Error(`market b mismatch: wanted ${b}, stored ${stored.b}`);
    const m = { id: String(r.data), b, outcomeIds: outs.map((o) => o.id), labels };
    this.markets.push(m);
    return m;
  }

  /** One call to the `trade` Edge Function as `member`. Never throws on HTTP errors. */
  async trade(member: Member, m: MarketFx, outcome: number, req: { buy: number } | { sell: number }): Promise<TradeResult> {
    const body = "buy" in req
      ? { marketId: m.id, outcomeId: m.outcomeIds[outcome], side: "buy", amount: req.buy }
      : { marketId: m.id, outcomeId: m.outcomeIds[outcome], side: "sell", shares: req.sell };
    const t0 = performance.now();
    const res = await fetch(`${this.cfg.supabaseUrl}/functions/v1/trade`, {
      method: "POST",
      headers: { Authorization: `Bearer ${member.token}`, apikey: this.cfg.publishableKey, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const ms = Math.round(performance.now() - t0);
    const text = await res.text();
    let json: Partial<TradeResult> & { error?: string; code?: string } = {};
    try {
      json = JSON.parse(text);
    } catch {
      json = { error: `non-JSON body: ${text.slice(0, 80)}` };
    }
    return { status: res.status, ms, tokens: json.tokens, shares: json.shares, pricesAfter: json.pricesAfter, code: json.code, error: json.error };
  }

  async balance(member: Member): Promise<number> {
    const r = await this.db.one<{ b: number }>(
      "select a.balance::float8 as b from public.memberships m join public.accounts a on a.id = m.account_id where m.jolly_id = $1 and m.user_id = $2",
      [this.jollyId, member.id],
    );
    return r.b;
  }

  async held(member: Member, m: MarketFx, outcome: number): Promise<number> {
    const r = await this.db.rows<{ shares: number }>("select shares from public.positions where user_id = $1 and outcome_id = $2", [member.id, m.outcomeIds[outcome]]);
    return r[0]?.shares ?? 0;
  }

  async state(m: MarketFx): Promise<{ version: number; q: number[]; q0: number[]; status: string; account: number }> {
    const mk = await this.db.one<{ version: number; status: string; account: number }>(
      "select mk.version::int as version, mk.status::text as status, a.balance::float8 as account from public.markets mk join public.accounts a on a.id = mk.account_id where mk.id = $1",
      [m.id],
    );
    const outs = await this.db.rows<{ q: number; initial_q: number }>("select q, initial_q from public.outcomes where market_id = $1 order by position", [m.id]);
    return { version: mk.version, status: mk.status, account: mk.account, q: outs.map((o) => o.q), q0: outs.map((o) => o.initial_q) };
  }
}

/**
 * Generic invariants for one market (and the Jolly's money): version, q vs Σ signed shares, positions
 * vs q, market account vs Σ trade costs, Σ balances = 0, balance = ledger sum, ledger txns paired.
 * `settled` markets: version has one extra bump and the market account is swept to 0.
 */
export async function checkInvariants(h: Harness, fx: Fixture, m: MarketFx, label: string, opts: { settled?: boolean } = {}): Promise<void> {
  const st = await fx.state(m);
  const trades = await fx.db.rows<{ outcome_id: string; side: string; qty: number; cost: number }>(
    "select outcome_id, side::text as side, qty, cost::float8 as cost from public.trades where market_id = $1",
    [m.id],
  );
  const positions = await fx.db.rows<{ outcome_id: string; shares: number }>("select outcome_id, coalesce(sum(shares),0) as shares from public.positions where market_id = $1 group by outcome_id", [m.id]);
  h.check(`${label}: version = trades${opts.settled ? " + 1" : ""}`, st.version, trades.length + (opts.settled ? 1 : 0));
  m.outcomeIds.forEach((oid, i) => {
    const net = trades.filter((t) => t.outcome_id === oid).reduce((s, t) => s + (t.side === "buy" ? t.qty : -t.qty), 0);
    h.check(`${label}: q[${m.labels[i]}] − q0 = Σ signed shares`, st.q[i] - st.q0[i], net, { tol: 1e-7 });
    if (!opts.settled) {
      const held = Number(positions.find((p) => p.outcome_id === oid)?.shares ?? 0);
      h.check(`${label}: Σ positions[${m.labels[i]}] = q − q0`, held, net, { tol: 1e-7 });
    }
  });
  h.check(`${label}: market account ${opts.settled ? "swept to 0" : "= Σ trade costs"}`, st.account, opts.settled ? 0 : cents(trades.reduce((s, t) => s + t.cost, 0)));
  await checkJollyMoney(h, fx, label);
}

export async function checkJollyMoney(h: Harness, fx: Fixture, label: string): Promise<void> {
  const accounts = await fx.db.rows<{ kind: string; balance: number; ledger: number }>(
    `select a.kind::text as kind, a.balance::float8 as balance,
            coalesce((select sum(l.amount) from public.ledger_entries l where l.account_id = a.id), 0)::float8 as ledger
     from public.accounts a where a.jolly_id = $1`,
    [fx.jollyId],
  );
  h.check(`${label}: Σ balances in the Jolly = 0`, cents(accounts.reduce((s, a) => s + a.balance, 0)) || 0, 0);
  h.check(`${label}: every balance = Σ its ledger rows`, accounts.filter((a) => cents(a.balance) !== cents(a.ledger)).length, 0);
  h.check(`${label}: no negative user balance`, accounts.filter((a) => a.kind === "user" && a.balance < 0).length, 0);
  const bad = await fx.db.one<{ n: number }>(
    "select count(*)::int as n from (select txn_id from public.ledger_entries where jolly_id = $1 group by txn_id having sum(amount) <> 0 or count(*) <> 2) t",
    [fx.jollyId],
  );
  h.check(`${label}: every ledger txn is a balanced pair`, bad.n, 0);
}

/** Cleanup (purge + Storage) then the read-only audit, as steps; both always run from the caller's `finally`. */
export async function cleanupAndAudit(h: Harness, fx: Fixture, ids: { cleanup: string; audit: string }): Promise<{ cleanup: CleanupResult | null; audit: AuditRow[] | null }> {
  let cleanup: CleanupResult | null = null;
  let audit: AuditRow[] | null = null;
  const known = { jollyIds: fx.jollyId ? [fx.jollyId] : [], userIds: fx.userIds() };
  try {
    await h.step(ids.cleanup, "Cleanup: purge synthetic Jolly and users", ["ops:cleanup"], async () => {
      cleanup = await cleanupRun(fx.cfg, fx.db, fx.runId, known);
      h.check("cleanup errors", cleanup.errors, []);
      h.check("synthetic Jolly purged", cleanup.jolliesPurged.length, known.jollyIds.length);
      h.check("synthetic users purged", cleanup.usersPurged, known.userIds.length);
    });
  } catch (e) {
    console.error("cleanup threw:", e);
  }
  try {
    await h.step(ids.audit, "Artifact audit (read-only SQL): zero rows for the run", ["ops:audit"], async () => {
      audit = await auditRun(fx.db, { runId: fx.runId, ...known, anonIds: [] });
      for (const row of audit) h.check(`audit ${row.table} = 0`, row.count, 0);
    });
  } catch (e) {
    console.error("audit threw:", e);
  }
  return { cleanup, audit };
}
