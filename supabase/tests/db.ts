import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, expect, inject } from "vitest";
import { quoteBuy, quoteSell } from "../functions/_shared/lmsr.ts";

// numeric → JS number for assertions (balances are numeric(14,2)).
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number);
pg.types.setTypeParser(pg.types.builtins.INT8, Number);

export const pool = new pg.Pool({ connectionString: inject("testDatabaseUrl"), max: 4 });
afterAll(() => pool.end());

type Role = { role: "authenticated"; uid: string } | { role: "anon" } | { role: "service_role" } | { role: "admin" };

async function run<T extends pg.QueryResultRow>(who: Role, text: string, params: unknown[] = []) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    if (who.role !== "admin") {
      const claims = who.role === "authenticated" ? { sub: who.uid, role: who.role } : { role: who.role };
      await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
      await c.query(`set local role ${who.role}`);
    }
    const res = await c.query<T>(text, params);
    await c.query("commit");
    return res;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export const asUser = <T extends pg.QueryResultRow = pg.QueryResultRow>(uid: string, text: string, params?: unknown[]) =>
  run<T>({ role: "authenticated", uid }, text, params);
export const asAnon = <T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params?: unknown[]) =>
  run<T>({ role: "anon" }, text, params);
export const asService = <T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params?: unknown[]) =>
  run<T>({ role: "service_role" }, text, params);
export const asAdmin = <T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params?: unknown[]) =>
  run<T>({ role: "admin" }, text, params);

/** Calls public.<fn>(name => value, …) as the given user and returns the first column of the first row. */
export async function rpc<T = unknown>(uid: string | null, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const names = Object.keys(args);
  const sql = `select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(", ")}) as r`;
  const params = Object.values(args);
  const res = uid ? await asUser(uid, sql, params) : await asAnon(sql, params);
  return res.rows[0].r as T;
}

export async function newUser(meta: Record<string, string> = {}, email = `u-${randomUUID().slice(0, 8)}@example.test`) {
  const res = await asAdmin<{ id: string }>(
    "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
    [email, JSON.stringify(meta)],
  );
  return res.rows[0].id;
}

/** Expects a promise to reject with the given SQLSTATE. */
export async function expectCode(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toMatchObject({ code });
}

/** A Jolly with an owner and `members` extra members who joined through an invite. */
export async function seedJolly(members = 2) {
  const owner = await newUser();
  const jolly = await rpc<string>(owner, "create_jolly", { p_name: "Test Jolly" });
  const invite = (await asUser<{ code: string }>(owner, "select code from public.create_invite($1)", [jolly])).rows[0];
  const users: string[] = [];
  for (let i = 0; i < members; i++) {
    const u = await newUser();
    await rpc(u, "accept_invite", { p_code: invite.code });
    users.push(u);
  }
  return { owner, jolly, users, code: invite.code };
}

export async function seedMarket(owner: string, jolly: string, extra: Record<string, unknown> = {}) {
  return rpc<string>(owner, "create_market", { p_jolly: jolly, p_title: "Will it snow?", ...extra });
}

export async function marketState(market: string) {
  const m = (await asAdmin<{ b: number; version: number; jolly_id: string }>(
    "select b, version, jolly_id from public.markets where id = $1",
    [market],
  )).rows[0];
  const outcomes = (await asAdmin<{ id: string; q: number }>(
    "select id, q from public.outcomes where market_id = $1 order by position",
    [market],
  )).rows;
  return { ...m, outcomes, q: outcomes.map((o) => o.q) };
}

/** Does what the trade Edge Function does: quote with lmsr.ts, apply with apply_trade as service_role. */
export async function trade(uid: string, market: string, outcome: number, side: "buy" | "sell", size: number) {
  const s = await marketState(market);
  const quote = side === "buy" ? quoteBuy(s.q, s.b, outcome, size) : quoteSell(s.q, s.b, outcome, size);
  const res = await asService(
    "select * from public.apply_trade($1, $2, $3, $4, $5, $6, $7)",
    [uid, market, s.outcomes[outcome].id, side, quote.shares, quote.tokens, s.version],
  );
  return { quote, trade: res.rows[0] };
}

export async function balanceOf(uid: string, jolly: string) {
  const r = await asAdmin<{ balance: number }>(
    "select a.balance from public.accounts a where a.jolly_id = $1 and a.owner_user_id = $2",
    [jolly, uid],
  );
  return r.rows[0].balance;
}

/** Asserts the per-Jolly conservation invariant and that every balance is explained by the ledger. */
export async function expectConserved(jolly: string) {
  const sum = await asAdmin<{ total: number }>("select sum(balance) as total from public.accounts where jolly_id = $1", [jolly]);
  expect(sum.rows[0].total).toBe(0);
  const drift = await asAdmin(
    `select a.id from public.accounts a
     left join public.ledger_entries l on l.account_id = a.id
     where a.jolly_id = $1
     group by a.id, a.balance
     having a.balance <> coalesce(sum(l.amount), 0)`,
    [jolly],
  );
  expect(drift.rows).toEqual([]);
}
