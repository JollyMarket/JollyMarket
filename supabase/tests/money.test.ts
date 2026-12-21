import { describe, expect, it } from "vitest";
import { DEFAULT_B, prices } from "../functions/_shared/lmsr.ts";
import {
  asAdmin,
  asService,
  asUser,
  balanceOf,
  expectCode,
  expectConserved,
  marketState,
  newUser,
  rpc,
  seedJolly,
  seedMarket,
  trade,
} from "./db.ts";

describe("jolly lifecycle", () => {
  it("create_jolly seeds the owner from the treasury", async () => {
    const owner = await newUser();
    const jolly = await rpc<string>(owner, "create_jolly", { p_name: "  Cookie Club  " });
    const j = (await asAdmin("select name, creator_id from public.jollies where id = $1", [jolly])).rows[0];
    expect(j).toEqual({ name: "Cookie Club", creator_id: owner });
    const accts = (await asAdmin("select kind, balance from public.accounts where jolly_id = $1 order by kind", [jolly])).rows;
    expect(accts).toEqual([
      { kind: "user", balance: 100 },
      { kind: "treasury", balance: -100 },
    ]);
    const m = (await asAdmin("select role from public.memberships where jolly_id = $1", [jolly])).rows;
    expect(m).toEqual([{ role: "owner" }]);
    await expectConserved(jolly);
  });

  it("requires authentication", async () => {
    await expectCode(rpc(null, "create_jolly", { p_name: "x" }), "42501");
  });

  it("rejects blank names", async () => {
    const owner = await newUser();
    await expectCode(rpc(owner, "create_jolly", { p_name: "   " }), "23514");
  });
});

describe("invites", () => {
  it("accepting seeds 100 tokens, is idempotent, and counts uses", async () => {
    const { jolly, users, code } = await seedJolly(1);
    expect(await balanceOf(users[0], jolly)).toBe(100);
    expect(await rpc(users[0], "accept_invite", { p_code: code.toUpperCase() })).toBe(jolly);
    const inv = (await asAdmin("select use_count from public.invites where code = $1", [code])).rows[0];
    expect(inv.use_count).toBe(1);
    await expectConserved(jolly);
  });

  it("rejects unknown, revoked, expired and exhausted codes", async () => {
    const { owner, jolly } = await seedJolly(0);
    const u = await newUser();
    await expectCode(rpc(u, "accept_invite", { p_code: "nope" }), "JM404");

    const revoked = (await asUser(owner, "select id, code from public.create_invite($1)", [jolly])).rows[0];
    await rpc(owner, "revoke_invite", { p_invite: revoked.id });
    await expectCode(rpc(u, "accept_invite", { p_code: revoked.code }), "JM409");

    const expired = (await asUser(owner, "select id, code from public.create_invite($1)", [jolly])).rows[0];
    await asAdmin("update public.invites set expires_at = now() - interval '1 minute' where id = $1", [expired.id]);
    await expectCode(rpc(u, "accept_invite", { p_code: expired.code }), "JM409");

    const once = (await asUser(owner, "select code from public.create_invite($1, null, 1)", [jolly])).rows[0];
    await rpc(await newUser(), "accept_invite", { p_code: once.code });
    await expectCode(rpc(u, "accept_invite", { p_code: once.code }), "JM409");
  });

  it("codes are always 10 symbols from the unambiguous alphabet", async () => {
    const codes = (await asAdmin<{ c: string }>("select public._random_code() as c from generate_series(1, 300)")).rows;
    for (const { c } of codes) expect(c).toMatch(/^[a-hjkmnp-z2-9]{10}$/);
  });

  it("enforces the member cap", async () => {
    const { jolly, code } = await seedJolly(1);
    await asAdmin("update public.jollies set member_cap = 2 where id = $1", [jolly]);
    await expectCode(rpc(await newUser(), "accept_invite", { p_code: code }), "JM409");
  });

  it("only the creator can invite or revoke", async () => {
    const { jolly, users, owner } = await seedJolly(1);
    await expectCode(asUser(users[0], "select public.create_invite($1)", [jolly]), "JM403");
    const inv = (await asUser(owner, "select id from public.create_invite($1)", [jolly])).rows[0];
    await expectCode(rpc(users[0], "revoke_invite", { p_invite: inv.id }), "JM404");
    await expectCode(
      asUser(owner, "select public.create_invite($1, now() - interval '1 day')", [jolly]),
      "JM400",
    );
  });

  it("invite_preview is available to anon and reports validity", async () => {
    const { code, owner, jolly } = await seedJolly(1);
    const preview = (await asUser(owner, "select * from public.invite_preview($1)", [code])).rows[0];
    expect(preview).toMatchObject({ jolly_name: "Test Jolly", member_count: 2, is_valid: true, already_member: true });
    const anon = await rpc(null, "invite_preview", { p_code: code });
    expect(anon).toBeTruthy();
    await asAdmin("update public.invites set revoked_at = now() where jolly_id = $1", [jolly]);
    const after = (await asUser(owner, "select is_valid from public.invite_preview($1)", [code])).rows[0];
    expect(after.is_valid).toBe(false);
  });
});

describe("market makers and market creation", () => {
  it("defaults: binary Yes/No at 0.5 with b = DEFAULT_B", async () => {
    const { owner, jolly } = await seedJolly(0);
    const market = await seedMarket(owner, jolly);
    const s = await marketState(market);
    expect(s.b).toBe(DEFAULT_B);
    expect(s.q).toEqual([0, 0]);
    const labels = (await asAdmin("select label from public.outcomes where market_id = $1 order by position", [market])).rows;
    expect(labels.map((r) => r.label)).toEqual(["Yes", "No"]);
    const acct = (await asAdmin("select a.kind, a.balance from public.markets m join public.accounts a on a.id = m.account_id where m.id = $1", [market])).rows[0];
    expect(acct).toEqual({ kind: "market", balance: 0 });
  });

  it("opening price override lands on the requested price", async () => {
    const { owner, jolly } = await seedJolly(0);
    const market = await seedMarket(owner, jolly, { p_initial_yes_price: 0.7 });
    const s = await marketState(market);
    expect(prices(s.q, s.b)[0]).toBeCloseTo(0.7, 12);
    const q0 = (await asAdmin("select initial_q from public.outcomes where market_id = $1 order by position", [market])).rows;
    expect(q0.map((r) => r.initial_q)).toEqual(s.q);
  });

  it("validates outcomes, close time and opening price", async () => {
    const { owner, jolly } = await seedJolly(0);
    await expectCode(seedMarket(owner, jolly, { p_outcomes: ["Only"] }), "JM400");
    await expectCode(seedMarket(owner, jolly, { p_outcomes: ["A", "a"] }), "JM400");
    await expectCode(seedMarket(owner, jolly, { p_outcomes: ["A", "B", "C"], p_initial_yes_price: 0.5 }), "JM400");
    await expectCode(seedMarket(owner, jolly, { p_initial_yes_price: 0.999 }), "JM400");
    await expectCode(seedMarket(owner, jolly, { p_close_time: new Date(Date.now() - 1000).toISOString() }), "JM400");
    const multi = await seedMarket(owner, jolly, { p_outcomes: ["Red", "Green", "Gold"] });
    expect((await marketState(multi)).q).toEqual([0, 0, 0]);
  });

  it("members need a live grant; grants can expire and be revoked", async () => {
    const { owner, jolly, users } = await seedJolly(2);
    const [mm, other] = users;
    await expectCode(seedMarket(mm, jolly), "JM403");
    await expectCode(rpc(mm, "grant_market_maker", { p_jolly: jolly, p_user: other }), "JM403");

    await rpc(owner, "grant_market_maker", { p_jolly: jolly, p_user: mm });
    await seedMarket(mm, jolly);

    await asAdmin("update public.market_maker_grants set expires_at = now() - interval '1 second' where user_id = $1", [mm]);
    await expectCode(seedMarket(mm, jolly), "JM403");

    await rpc(owner, "grant_market_maker", {
      p_jolly: jolly,
      p_user: mm,
      p_expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    });
    await seedMarket(mm, jolly);
    const live = (await asAdmin("select count(*)::int as n from public.market_maker_grants where user_id = $1 and revoked_at is null", [mm])).rows[0];
    expect(live.n).toBe(1);

    await rpc(owner, "revoke_market_maker", { p_jolly: jolly, p_user: mm });
    await expectCode(seedMarket(mm, jolly), "JM403");
    await expectCode(rpc(owner, "grant_market_maker", { p_jolly: jolly, p_user: await newUser() }), "JM404");
  });
});

describe("trading via apply_trade", () => {
  it("buy debits the trader, credits the market account and records everything", async () => {
    const { owner, jolly, users } = await seedJolly(1);
    const market = await seedMarket(owner, jolly);
    const { quote, trade: t } = await trade(users[0], market, 0, "buy", 10);
    expect(await balanceOf(users[0], jolly)).toBe(90);
    const s = await marketState(market);
    expect(s.q[0]).toBeCloseTo(quote.shares, 12);
    expect(s.version).toBe(1);
    expect(t).toMatchObject({ side: "buy", cost: 10 });
    const pos = (await asAdmin("select shares, avg_cost from public.positions where user_id = $1", [users[0]])).rows[0];
    expect(pos.shares).toBeCloseTo(quote.shares, 12);
    expect(pos.avg_cost).toBeCloseTo(10 / quote.shares, 12);
    const ledger = (await asAdmin("select amount, type from public.ledger_entries where ref_id = $1 order by amount", [t.id])).rows;
    expect(ledger).toEqual([
      { amount: -10, type: "trade" },
      { amount: 10, type: "trade" },
    ]);
    await expectConserved(jolly);
  });

  it("sell pays floored proceeds and closing the position resets avg_cost", async () => {
    const { owner, jolly, users } = await seedJolly(1);
    const market = await seedMarket(owner, jolly);
    const { quote } = await trade(users[0], market, 1, "buy", 20);
    const { quote: sold } = await trade(users[0], market, 1, "sell", quote.shares);
    expect(sold.tokens).toBeLessThanOrEqual(20);
    expect(await balanceOf(users[0], jolly)).toBeCloseTo(80 + sold.tokens, 2);
    const pos = (await asAdmin("select shares, avg_cost from public.positions where user_id = $1", [users[0]])).rows[0];
    expect(pos).toEqual({ shares: 0, avg_cost: 0 });
    await expectConserved(jolly);
  });

  it("rejects overspending, oversized sells, stale quotes and non-members", async () => {
    const { owner, jolly, users } = await seedJolly(1);
    const market = await seedMarket(owner, jolly);
    await expectCode(trade(users[0], market, 0, "buy", 100.01), "JM402");
    await expectCode(trade(users[0], market, 0, "sell", 1), "JM409");
    await expectCode(trade(await newUser(), market, 0, "buy", 1), "JM403");

    const s = await marketState(market);
    await trade(users[0], market, 0, "buy", 5);
    const stale = asService("select public.apply_trade($1, $2, $3, 'buy', 3, 1, $4)", [users[0], market, s.outcomes[0].id, s.version]);
    await expectCode(stale, "JM409");
    // The stale-quote error carries the market as it is now, so callers can re-quote without re-reading.
    const now = await marketState(market);
    const err = await stale.catch((e: { hint?: string; detail?: string }) => e);
    expect(err).toMatchObject({ hint: "stale_quote" });
    expect(JSON.parse((err as { detail: string }).detail)).toEqual({
      version: now.version,
      outcomes: now.outcomes.map((o) => ({ id: o.id, q: o.q })),
    });
  });

  it("rejects quotes outside price bounds and malformed sizes", async () => {
    const { owner, jolly, users } = await seedJolly(1);
    const market = await seedMarket(owner, jolly);
    const s = await marketState(market);
    const apply = (shares: number | string, tokens: number | string) =>
      asService("select public.apply_trade($1, $2, $3, 'buy', $4, $5, 0)", [users[0], market, s.outcomes[0].id, shares, tokens]);
    await expectCode(apply(5, 5), "JM400");
    await expectCode(apply("NaN", 1), "JM400");
    await expectCode(apply("Infinity", 1), "JM400");
    await expectCode(apply(5, 1.234), "JM400");
    await expectCode(apply(5, 0), "JM400");
  });

  it("is closed after close_time and not callable by end users", async () => {
    const { owner, jolly, users } = await seedJolly(1);
    const market = await seedMarket(owner, jolly);
    const s = await marketState(market);
    await expectCode(
      asUser(users[0], "select public.apply_trade($1, $2, $3, 'buy', 5, 1, 0)", [users[0], market, s.outcomes[0].id]),
      "42501",
    );
    await asAdmin("update public.markets set close_time = now() - interval '1 second' where id = $1", [market]);
    await expectCode(trade(users[0], market, 0, "buy", 1), "JM409");
  });
});

describe("resolution", () => {
  it("pays winners from the market account and sweeps the remainder to the treasury", async () => {
    const { owner, jolly, users } = await seedJolly(2);
    const [alice, bob] = users;
    const market = await seedMarket(owner, jolly);
    const { quote: a } = await trade(alice, market, 0, "buy", 30);
    await trade(bob, market, 1, "buy", 20);

    await expectCode(rpc(alice, "resolve_market", { p_market: market, p_winning_outcome: (await marketState(market)).outcomes[0].id }), "JM403");
    const yes = (await marketState(market)).outcomes[0].id;
    await rpc(owner, "resolve_market", { p_market: market, p_winning_outcome: yes, p_writeup_md: "It snowed." });

    expect(await balanceOf(alice, jolly)).toBeCloseTo(70 + Math.round(a.shares * 100) / 100, 2);
    expect(await balanceOf(bob, jolly)).toBe(80);
    const mk = (await asAdmin("select m.status, a.balance from public.markets m join public.accounts a on a.id = m.account_id where m.id = $1", [market])).rows[0];
    expect(mk).toEqual({ status: "resolved", balance: 0 });
    const pos = (await asAdmin("select shares from public.positions where user_id = $1", [alice])).rows[0];
    expect(pos.shares).toBe(0);
    const res = (await asAdmin("select winning_outcome_id, writeup_md, resolved_by from public.resolutions where market_id = $1", [market])).rows[0];
    expect(res).toEqual({ winning_outcome_id: yes, writeup_md: "It snowed.", resolved_by: owner });
    await expectConserved(jolly);

    await expectCode(rpc(owner, "resolve_market", { p_market: market, p_winning_outcome: yes }), "JM409");
    await expectCode(trade(alice, market, 0, "buy", 1), "JM409");
  });

  it("losing positions are zeroed on resolution too", async () => {
    const { owner, jolly, users } = await seedJolly(2);
    const [alice, bob] = users;
    const market = await seedMarket(owner, jolly);
    await trade(alice, market, 0, "buy", 20);
    await trade(bob, market, 1, "buy", 15);
    await rpc(owner, "resolve_market", { p_market: market, p_winning_outcome: (await marketState(market)).outcomes[0].id });
    const open = (await asAdmin<{ n: number }>("select count(*)::int as n from public.positions where market_id = $1 and shares > 0", [market])).rows[0];
    expect(open.n).toBe(0);
    await expectConserved(jolly);
  });

  it("a market-maker author resolves only with a live grant that can resolve; outsiders cannot see it", async () => {
    const { owner, jolly, users } = await seedJolly(1);
    const author = users[0];
    await rpc(owner, "grant_market_maker", { p_jolly: jolly, p_user: author, p_can_resolve: true });
    const market = await seedMarket(author, jolly);
    const second = await seedMarket(author, jolly);
    const s = await marketState(market);
    await expectCode(rpc(await newUser(), "resolve_market", { p_market: market, p_winning_outcome: s.outcomes[1].id }), "JM404");
    await expectCode(rpc(author, "resolve_market", { p_market: market, p_winning_outcome: owner }), "JM404");
    await rpc(author, "resolve_market", { p_market: market, p_winning_outcome: s.outcomes[1].id });

    await rpc(owner, "revoke_market_maker", { p_jolly: jolly, p_user: author });
    const s2 = await marketState(second);
    await expectCode(rpc(author, "resolve_market", { p_market: second, p_winning_outcome: s2.outcomes[0].id }), "JM403");
    await expectConserved(jolly);
  });
});

describe("cancellation", () => {
  it("refunds net cost floored at zero, zeroes positions and settles the market account", async () => {
    const { owner, jolly, users } = await seedJolly(2);
    const [alice, bob] = users;
    const market = await seedMarket(owner, jolly);
    await trade(alice, market, 0, "buy", 25);
    const { quote: b1 } = await trade(bob, market, 1, "buy", 10);
    // Alice pushes NO up, Bob sells into it at a profit: his net cost goes negative.
    await trade(alice, market, 1, "buy", 40);
    const { quote: sold } = await trade(bob, market, 1, "sell", b1.shares);
    expect(sold.tokens).toBeGreaterThan(10);

    await rpc(owner, "cancel_market", { p_market: market, p_reason: "Ambiguous" });
    expect(await balanceOf(alice, jolly)).toBe(100);
    expect(await balanceOf(bob, jolly)).toBeCloseTo(90 + sold.tokens, 2);
    const open = (await asAdmin("select count(*)::int as n from public.positions where market_id = $1 and shares > 0", [market])).rows[0];
    expect(open.n).toBe(0);
    const mk = (await asAdmin("select m.status, m.cancel_reason, a.balance from public.markets m join public.accounts a on a.id = m.account_id where m.id = $1", [market])).rows[0];
    expect(mk).toEqual({ status: "cancelled", cancel_reason: "Ambiguous", balance: 0 });
    await expectConserved(jolly);
    await expectCode(rpc(owner, "cancel_market", { p_market: market }), "JM409");
  });

  it("treasury covers a market account that ends negative (MM loss)", async () => {
    const { owner, jolly, users } = await seedJolly(2);
    const [alice, bob] = users;
    const market = await seedMarket(owner, jolly);
    const { quote: a } = await trade(alice, market, 0, "buy", 10);
    await trade(bob, market, 0, "buy", 40);
    // Alice sells into Bob's demand at a profit; the market account pays out more than it took from her.
    await trade(alice, market, 0, "sell", a.shares);
    await rpc(owner, "resolve_market", { p_market: market, p_winning_outcome: (await marketState(market)).outcomes[0].id });
    const sweep = (await asAdmin(
      `select l.amount from public.ledger_entries l join public.markets m on m.account_id = l.account_id
       where m.id = $1 and l.type = 'sweep'`,
      [market],
    )).rows;
    expect(sweep).toHaveLength(1);
    expect(sweep[0].amount).toBeGreaterThan(0); // treasury → market
    const acct = (await asAdmin("select a.balance from public.markets m join public.accounts a on a.id = m.account_id where m.id = $1", [market])).rows[0];
    expect(acct.balance).toBe(0);
    await expectConserved(jolly);
  });

  it("only the creator or author can cancel", async () => {
    const { owner, jolly, users } = await seedJolly(1);
    const market = await seedMarket(owner, jolly);
    await expectCode(rpc(users[0], "cancel_market", { p_market: market }), "JM403");
  });
});

describe("ledger integrity", () => {
  it("is append-only, and a Jolly with history can't be deleted out from under it", async () => {
    const { jolly } = await seedJolly(0);
    await expectCode(asAdmin("update public.ledger_entries set amount = 1 where jolly_id = $1", [jolly]), "JM403");
    await expectCode(asAdmin("delete from public.ledger_entries where jolly_id = $1", [jolly]), "JM403");
    await expectCode(asAdmin("delete from public.jollies where id = $1", [jolly]), "23503");
  });

  it("rejects an unbalanced transaction at commit", async () => {
    const { jolly } = await seedJolly(0);
    const acct = (await asAdmin("select id from public.accounts where jolly_id = $1 and kind = 'treasury'", [jolly])).rows[0];
    await expectCode(
      asAdmin(
        "insert into public.ledger_entries (jolly_id, txn_id, account_id, amount, type) values ($1, gen_random_uuid(), $2, 5, 'sweep')",
        [jolly, acct.id],
      ),
      "JM500",
    );
  });

  it("conserves tokens across a busy multi-outcome market", async () => {
    const { owner, jolly, users } = await seedJolly(3);
    const market = await seedMarket(owner, jolly, { p_outcomes: ["Red", "Green", "Gold"] });
    let bobRed = 0;
    for (const [ui, oi, amt] of [[0, 0, 7.5], [1, 1, 12], [2, 2, 3.33], [0, 1, 9], [1, 0, 21], [2, 0, 1]] as const) {
      const { quote } = await trade(users[ui], market, oi, "buy", amt);
      if (ui === 1 && oi === 0) bobRed += quote.shares;
    }
    await trade(users[1], market, 0, "sell", bobRed / 2);
    await expectConserved(jolly);
    await rpc(owner, "resolve_market", { p_market: market, p_winning_outcome: (await marketState(market)).outcomes[0].id });
    await expectConserved(jolly);
  });
});
