/**
 * Model of the `trade` Edge Function's concurrency control, run against a disposable local
 * Postgres with the real migrations and the real planTrade/apply_trade. Network latency is injected
 * (RTT ms per round trip, split around each query) so lock/retry behaviour looks like prod's.
 *
 *   mise exec postgres@17 -- bash scripts/with-test-db.sh env RTT=25 ROUNDS=15 SIZES=9,20 npx tsx scripts/bench-trade-contention.mts
 *   (ONLY=A,D12,E picks strategies by name prefix)
 *
 * Never point DATABASE_URL at a real project: it drops and recreates a `bench` database.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { classifyRpcError, planTrade, TradeError } from "../supabase/functions/_shared/trade-plan.ts";

pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number);
pg.types.setTypeParser(pg.types.builtins.INT8, Number);
const ROOT = join(import.meta.dirname, "..", "supabase");
const RTT = Number(process.env.RTT ?? 25);
const ROUNDS = Number(process.env.ROUNDS ?? 15);
const SIZES = (process.env.SIZES ?? "9,20").split(",").map(Number);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jitter = (max: number) => Math.random() * max;

if (!process.env.DATABASE_URL || /supabase\.(co|com)/.test(process.env.DATABASE_URL)) throw new Error("DATABASE_URL must be a disposable local Postgres (scripts/with-test-db.sh)");
const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
await admin.connect();
await admin.query("drop database if exists bench with (force)");
await admin.query("create database bench");
await admin.end();
const url = new URL(process.env.DATABASE_URL!);
url.pathname = "/bench";
const pool = new pg.Pool({ connectionString: url.toString(), max: 80 });
const q = (text: string, params: unknown[] = []) => pool.query(text, params);
await q(readFileSync(join(ROOT, "tests", "bootstrap.sql"), "utf8"));
for (const f of readdirSync(join(ROOT, "migrations")).filter((x) => x.endsWith(".sql")).sort()) await q(readFileSync(join(ROOT, "migrations", f), "utf8"));

async function asUser<T>(uid: string, text: string, params: unknown[] = []): Promise<T[]> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: uid, role: "authenticated" })]);
    await c.query("set local role authenticated");
    const r = await c.query(text, params);
    await c.query("commit");
    return r.rows as T[];
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

async function seed(n: number) {
  const users: string[] = [];
  for (let i = 0; i < n; i++) users.push((await q("insert into auth.users (email) values ($1) returning id", [`u${i}-${randomUUID().slice(0, 6)}@x.test`])).rows[0].id);
  const [{ create_jolly: jolly }] = await asUser<{ create_jolly: string }>(users[0], "select public.create_jolly('Bench') as create_jolly").then((r) => r.map((x) => ({ create_jolly: (x as unknown as { create_jolly: string }).create_jolly })));
  await q("update public.jollies set starting_balance = 1000000 where id = $1", [jolly]);
  const [{ code }] = await asUser<{ code: string }>(users[0], "select code from public.create_invite($1)", [jolly]);
  for (const u of users.slice(1)) await asUser(u, "select public.accept_invite($1)", [code]);
  await q("update public.accounts set balance = 1000000 where jolly_id = $1 and kind = 'user'", [jolly]);
  return { users, jolly: jolly as string };
}

async function newMarket(owner: string, jolly: string) {
  const [{ id }] = await asUser<{ id: string }>(owner, "select public.create_market($1, 'Bench', '', array['Yes','No'], null, null) as id", [jolly]);
  const outs = (await q("select id from public.outcomes where market_id = $1 order by position", [id])).rows;
  return { id, yes: outs[0].id as string, no: outs[1].id as string };
}

interface Result { ok: boolean; ms: number; attempts: number; calls: number; code?: string; msg?: string }
type Strategy = (user: string, market: { id: string; yes: string }, st: { calls: number }) => Promise<{ attempts: number }>;
// Users alternate sides so prices stay near 0.5 (one-way flow saturates the market and would confound the comparison).

const rt = async <T,>(st: { calls: number }, f: () => Promise<T>): Promise<T> => {
  st.calls++;
  await sleep(RTT / 2);
  try {
    return await f();
  } finally {
    await sleep(RTT / 2);
  }
};

const readMarket = (st: { calls: number }, id: string) => rt(st, async () => (await q("select id, status, close_time, b, version, jolly_id from public.markets where id = $1", [id])).rows[0]);
const readRest = (st: { calls: number }, jolly: string, user: string, id: string) =>
  Promise.all([
    rt(st, async () => (await q("select a.balance::float8 as balance from public.memberships m join public.accounts a on a.id = m.account_id where m.jolly_id = $1 and m.user_id = $2", [jolly, user])).rows[0]),
    rt(st, async () => (await q("select id, q from public.outcomes where market_id = $1 order by position", [id])).rows),
  ]);
const plan = (m: { id: string; status: "open"; close_time: null; b: number; version: number }, outcomes: { id: string; q: number }[], balance: number, yes: string) =>
  planTrade({ id: m.id, status: m.status, closeTime: m.close_time, b: m.b, version: m.version, outcomes }, { marketId: m.id, outcomeId: yes, side: "buy", amount: 5 }, { now: new Date(), balance, heldShares: 0 });
const apply = (fn: string, st: { calls: number }, user: string, mid: string, p: ReturnType<typeof plan>) =>
  rt(st, () => q(`select * from public.${fn}($1,$2,$3,'buy',$4,$5,$6)`, [user, mid, p.outcomeId, p.shares, p.tokens, p.expectedVersion]));

/** Current implementation: re-read market + membership + outcomes every attempt; no backoff. */
const reread = (attempts: number, backoff: (a: number) => number): Strategy => async (user, mk, st) => {
  for (let a = 1; a <= attempts; a++) {
    const m = await readMarket(st, mk.id);
    const [mem, outs] = await readRest(st, m.jolly_id, user, mk.id);
    const p = plan(m, outs, mem.balance, mk.yes);
    try {
      await apply("apply_trade", st, user, mk.id, p);
      return { attempts: a };
    } catch (e) {
      const c = classifyRpcError(e as { code?: string; message?: string; hint?: string });
      if (c instanceof TradeError) throw c;
      await sleep(backoff(a));
    }
  }
  throw new TradeError(409, "JM409", "busy");
};

/** Stale error carries the fresh version + q: replan from it without re-reading. */
const snapshot = (attempts: number, backoff: (a: number) => number): Strategy => async (user, mk, st) => {
  const m = await readMarket(st, mk.id);
  const [mem, outs0] = await readRest(st, m.jolly_id, user, mk.id);
  let version = m.version as number;
  let outs = outs0 as { id: string; q: number }[];
  for (let a = 1; a <= attempts; a++) {
    const p = plan({ ...m, version }, outs, mem.balance, mk.yes);
    try {
      await apply("apply_trade", st, user, mk.id, p);
      return { attempts: a };
    } catch (e) {
      const err = e as { code?: string; message?: string; hint?: string; detail?: string };
      const c = classifyRpcError({ ...err, details: err.detail }); // pg calls it `detail`, PostgREST `details`
      if (c instanceof TradeError) throw c;
      if (!c.retry) throw new Error("stale quote without a snapshot");
      ({ version, outcomes: outs } = c.retry);
      await sleep(backoff(a));
    }
  }
  throw new TradeError(409, "JM409", "busy");
};

/** One transaction: lock the market row, read, plan, apply, commit. No retries needed. */
const lockThenPlan: Strategy = async (user, mk, st) => {
  const c = await pool.connect();
  try {
    const m0 = await readMarket(st, mk.id); // cheap pre-read (jolly id, b); the real read happens under the lock
    const mem = await rt(st, async () => (await q("select a.balance::float8 as balance from public.memberships ms join public.accounts a on a.id = ms.account_id where ms.jolly_id = $1 and ms.user_id = $2", [m0.jolly_id, user])).rows[0]);
    await rt(st, () => c.query("begin"));
    // Lock and read are separate statements on purpose: one `select … for update` with subselects would read
    // outcomes with the snapshot taken BEFORE the lock wait (READ COMMITTED), i.e. stale q under a fresh version.
    const m = (await rt(st, () => c.query("select id, status, close_time, b, version, jolly_id from public.markets where id = $1 for update", [mk.id]))).rows[0];
    const outs = (await rt(st, () => c.query("select id, q from public.outcomes where market_id = $1 order by position", [mk.id]))).rows;
    const p = plan(m, outs, mem.balance, mk.yes);
    await rt(st, () => c.query("select * from public.apply_trade($1,$2,$3,'buy',$4,$5,$6)", [user, mk.id, p.outcomeId, p.shares, p.tokens, p.expectedVersion]));
    await rt(st, () => c.query("commit"));
    return { attempts: 1 };
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
};

const ONLY = process.env.ONLY?.split(",");
const ALL: [string, Strategy][] = [
  ["A current: re-read, 3 attempts, no backoff", reread(3, () => 0)],
  ["B re-read, 8 attempts, no backoff", reread(8, () => 0)],
  ["C re-read, 8 attempts, jittered backoff", reread(8, (a) => jitter(10 * a))],
  ["D3 stale error carries q, 3 attempts", snapshot(3, () => 0)],
  ["D12 stale error carries q, 12 attempts, jitter", snapshot(12, (a) => jitter(5 * a))],
  ["D25 stale error carries q, 25 attempts, jitter", snapshot(25, (a) => jitter(5 * Math.min(a, 6)))],
  ["E lock row, plan, apply in one txn", lockThenPlan],
];
const STRATEGIES = ALL.filter(([n]) => !ONLY || ONLY.some((o) => n.startsWith(o)));

const pct = (xs: number[], p: number) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))] ?? NaN;
console.log(`RTT ${RTT} ms per call, ${ROUNDS} rounds, start jitter 0-10 ms\n`);
console.log("| N | Strategy | Success | p50 ms | p95 ms | max ms | Attempts/req | DB calls/req |\n|---|---|---|---|---|---|---|---|");
for (const n of SIZES) {
  const { users, jolly } = await seed(n);
  for (const [name, strat] of STRATEGIES) {
    const mk = await newMarket(users[0], jolly);
    const results: Result[] = [];
    for (let r = 0; r < ROUNDS; r++) {
      const batch = await Promise.all(
        users.map(async (u, i): Promise<Result> => {
          await sleep(jitter(10));
          const st = { calls: 0 };
          const t0 = performance.now();
          try {
            const { attempts } = await strat(u, { id: mk.id, yes: i % 2 ? mk.no : mk.yes }, st);
            return { ok: true, ms: performance.now() - t0, attempts, calls: st.calls };
          } catch (e) {
            return { ok: false, ms: performance.now() - t0, attempts: 0, calls: st.calls, code: (e as { code?: string }).code, msg: (e as { message?: string }).message };
          }
        }),
      );
      results.push(...batch);
    }
    const ok = results.filter((x) => x.ok);
    const other = results.filter((x) => !x.ok && x.code !== "JM409").length;
    const msgs = new Map<string, number>();
    for (const x of results) if (!x.ok && x.code !== "JM409") msgs.set(`${x.code} ${x.msg}`, (msgs.get(`${x.code} ${x.msg}`) ?? 0) + 1);
    if (msgs.size) console.log("  other errors:", JSON.stringify([...msgs]));
    console.log(
      `| ${n} | ${name} | ${((ok.length / results.length) * 100).toFixed(0)}%${other ? ` (+${other} other errors)` : ""} | ${pct(ok.map((x) => x.ms), 50).toFixed(0)} | ${pct(ok.map((x) => x.ms), 95).toFixed(0)} | ${Math.max(...ok.map((x) => x.ms)).toFixed(0)} | ${(ok.reduce((s, x) => s + x.attempts, 0) / ok.length).toFixed(1)} | ${(results.reduce((s, x) => s + x.calls, 0) / results.length).toFixed(1)} |`,
    );
    const v = (await q("select version from public.markets where id = $1", [mk.id])).rows[0].version;
    if (v !== ok.length) console.log(`  !! version ${v} ≠ successes ${ok.length}`);
    const drift = (await q("select o.id, o.q - coalesce((select sum(case when t.side = 'buy' then t.qty else -t.qty end) from public.trades t where t.outcome_id = o.id), 0) as drift from public.outcomes o where o.market_id = $1", [mk.id])).rows;
    if (drift.some((d) => Math.abs(d.drift) > 1e-6)) console.log("  !! q ≠ Σ trade shares (mispriced trades?)", JSON.stringify(drift));
  }
}
await pool.end();
