import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { hashAgentKey } from "../functions/_shared/agent-auth.ts";
import {
  asAdmin,
  asAnon,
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

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

/** Calls a service-role-only agent_* RPC the way the mcp Edge Function does. */
async function agent<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const names = Object.keys(args);
  const res = await asService(
    `select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(", ")}) as r`,
    Object.values(args),
  );
  return res.rows[0].r as T;
}

async function mintKey(uid: string, jolly: string, days = 30) {
  const key = await rpc<string>(uid, "create_agent_key", { p_jolly: jolly, p_name: "Resolver bot", p_expires_at: inDays(days) });
  const hash = await hashAgentKey(key);
  const id = (await asAdmin<{ id: string }>("select id from public.agent_keys where key_hash = $1", [hash])).rows[0].id;
  return { key, hash, id };
}

const evidenceArgs = (hash: string, jolly: string, market: string, extra: Record<string, unknown> = {}) => ({
  p_key_hash: hash,
  p_market: market,
  p_storage_path: `${jolly}/${market}/${randomUUID()}-shot.png`,
  p_file_name: "shot.png",
  p_content_type: "image/png",
  p_size_bytes: 1234,
  p_sha256: "a".repeat(64),
  p_source_url: "https://www.bbc.co.uk/sport",
  ...extra,
});

/** Owner, a market maker allowed to resolve, one without, and a plain member. */
async function seedRoles() {
  const { owner, jolly, users } = await seedJolly(3);
  const [flagged, unflagged, member] = users;
  await rpc(owner, "grant_market_maker", { p_jolly: jolly, p_user: flagged, p_can_resolve: true });
  await rpc(owner, "grant_market_maker", { p_jolly: jolly, p_user: unflagged });
  return { owner, jolly, flagged, unflagged, member };
}

async function canResolve(uid: string, market: string) {
  return (await asUser<{ ok: boolean }>(uid, "select public.can_resolve_market($1) as ok", [market])).rows[0].ok;
}

async function resolveAs(uid: string, market: string) {
  const s = await marketState(market);
  return rpc(uid, "resolve_market", { p_market: market, p_winning_outcome: s.outcomes[0].id });
}

describe("resolve permission", () => {
  it("owner: any market; market maker: own markets only with a live can_resolve grant", async () => {
    const { owner, jolly, flagged, unflagged, member } = await seedRoles();
    const flaggedMarket = await seedMarket(flagged, jolly);
    const unflaggedMarket = await seedMarket(unflagged, jolly);
    const ownerMarket = await seedMarket(owner, jolly);

    expect(await canResolve(owner, unflaggedMarket)).toBe(true);
    expect(await canResolve(flagged, flaggedMarket)).toBe(true);
    expect(await canResolve(unflagged, unflaggedMarket)).toBe(false);
    expect(await canResolve(flagged, ownerMarket)).toBe(false);
    expect(await canResolve(member, ownerMarket)).toBe(false);

    await expectCode(resolveAs(unflagged, unflaggedMarket), "JM403");
    await expectCode(resolveAs(flagged, ownerMarket), "JM403");
    await expectCode(resolveAs(member, ownerMarket), "JM403");
    await resolveAs(flagged, flaggedMarket);
    await resolveAs(owner, unflaggedMarket);
    await expectConserved(jolly);
  });

  it("an expired grant stops the author resolving", async () => {
    const { jolly, flagged } = await seedRoles();
    const market = await seedMarket(flagged, jolly);
    await asAdmin("update public.market_maker_grants set expires_at = now() - interval '1 second' where user_id = $1", [flagged]);
    expect(await canResolve(flagged, market)).toBe(false);
    await expectCode(resolveAs(flagged, market), "JM403");
  });

  it("can_resolve_in_jolly is true for the owner and flagged makers only", async () => {
    const { owner, jolly, flagged, unflagged, member } = await seedRoles();
    const check = async (uid: string) => rpc<boolean>(uid, "can_resolve_in_jolly", { p_jolly: jolly });
    expect(await check(owner)).toBe(true);
    expect(await check(flagged)).toBe(true);
    expect(await check(unflagged)).toBe(false);
    expect(await check(member)).toBe(false);
    expect(await check(await newUser())).toBe(false);
  });

  it("cancel and evidence storage follow the same rule", async () => {
    const { jolly, flagged, unflagged } = await seedRoles();
    const flaggedMarket = await seedMarket(flagged, jolly);
    const unflaggedMarket = await seedMarket(unflagged, jolly);
    const writable = async (uid: string, market: string) =>
      (await asUser<{ ok: boolean }>(uid, "select public.evidence_path_writable($1) as ok", [`${jolly}/${market}/${randomUUID()}-a.png`])).rows[0].ok;
    expect(await writable(flagged, flaggedMarket)).toBe(true);
    expect(await writable(unflagged, unflaggedMarket)).toBe(false);
    await expectCode(rpc(unflagged, "cancel_market", { p_market: unflaggedMarket }), "JM403");
    await rpc(flagged, "cancel_market", { p_market: flaggedMarket });
  });

  it("web evidence can't be added once a market is settled", async () => {
    const { owner, jolly } = await seedJolly(0);
    const market = await seedMarket(owner, jolly);
    await resolveAs(owner, market);
    await expectCode(
      rpc(owner, "add_resolution_evidence", {
        p_market: market,
        p_storage_path: `${jolly}/${market}/${randomUUID()}-late.png`,
        p_file_name: "late.png",
        p_content_type: "image/png",
        p_size_bytes: 10,
        p_sha256: "a".repeat(64),
      }),
      "JM409",
    );
  });

  it("re-granting without p_can_resolve keeps the flag; an explicit value replaces it", async () => {
    const { owner, jolly, flagged } = await seedRoles();
    const live = async () =>
      (await asAdmin<{ can_resolve: boolean; expires_at: Date | null }>(
        "select can_resolve, expires_at from public.market_maker_grants where user_id = $1 and revoked_at is null",
        [flagged],
      )).rows;
    await rpc(owner, "grant_market_maker", { p_jolly: jolly, p_user: flagged, p_expires_at: inDays(7) });
    expect(await live()).toMatchObject([{ can_resolve: true }]);
    await rpc(owner, "grant_market_maker", { p_jolly: jolly, p_user: flagged, p_can_resolve: false });
    expect(await live()).toEqual([{ can_resolve: false, expires_at: null }]);
    await rpc(owner, "grant_market_maker", { p_jolly: jolly, p_user: flagged });
    expect(await live()).toMatchObject([{ can_resolve: false }]);
  });

  it("grant_market_maker records can_resolve, defaulting to false", async () => {
    const { jolly, flagged, unflagged } = await seedRoles();
    const rows = (await asAdmin(
      "select user_id, can_resolve from public.market_maker_grants where jolly_id = $1 and revoked_at is null",
      [jolly],
    )).rows;
    expect(rows).toEqual(expect.arrayContaining([
      { user_id: flagged, can_resolve: true },
      { user_id: unflagged, can_resolve: false },
    ]));
  });
});

describe("agent keys", () => {
  it("the owner mints a jm_ key whose sha256 is stored, never the key", async () => {
    const { owner, jolly } = await seedJolly(0);
    const { key, hash } = await mintKey(owner, jolly);
    expect(key).toMatch(/^jm_[0-9a-f]{64}$/);
    const row = (await asAdmin("select key_hash, key_prefix, name, user_id from public.agent_keys where key_hash = $1", [hash])).rows[0];
    expect(row).toEqual({ key_hash: hash, key_prefix: key.slice(0, 11), name: "Resolver bot", user_id: owner });
    const stored = (await asAdmin("select count(*)::int as n from public.agent_keys where key_hash = $1", [key])).rows[0];
    expect(stored.n).toBe(0);
  });

  it("only the owner and flagged market makers can mint", async () => {
    const { jolly, flagged, unflagged, member } = await seedRoles();
    await mintKey(flagged, jolly);
    for (const uid of [unflagged, member, await newUser()]) {
      await expectCode(mintKey(uid, jolly), "JM403");
    }
  });

  it("validates name and expiry", async () => {
    const { owner, jolly } = await seedJolly(0);
    const mint = (name: string, expires: string | null) =>
      rpc(owner, "create_agent_key", { p_jolly: jolly, p_name: name, p_expires_at: expires });
    await expectCode(mint("bot", null), "JM400");
    await expectCode(mint("bot", inDays(91)), "JM400");
    await expectCode(mint("bot", inDays(-1)), "JM400");
    await expectCode(mint("   ", inDays(1)), "JM400");
    await expectCode(mint("x".repeat(61), inDays(1)), "JM400");
    expect(await mint("bot", inDays(90))).toMatch(/^jm_/);
  });

  it("caps live keys at 5 per user per jolly; revoked keys don't count", async () => {
    const { owner, jolly } = await seedJolly(0);
    const keys = [];
    for (let i = 0; i < 5; i++) keys.push(await mintKey(owner, jolly));
    await expectCode(mintKey(owner, jolly), "JM409");
    await rpc(owner, "revoke_agent_key", { p_key: keys[0].id });
    await mintKey(owner, jolly);
  });

  it("clients can't read key_hash; members see their own keys, the owner sees all", async () => {
    const { owner, jolly, flagged } = await seedRoles();
    const other = await newUser();
    const ownerKey = await mintKey(owner, jolly);
    const makerKey = await mintKey(flagged, jolly);
    await expectCode(asUser(flagged, "select key_hash from public.agent_keys"), "42501");
    await expectCode(asUser(flagged, "select * from public.agent_keys"), "42501");
    await expectCode(asUser(owner, "insert into public.agent_keys (jolly_id, user_id, name, key_hash, key_prefix, expires_at) values ($1, $2, 'x', $3, 'jm_', now())", [jolly, owner, "b".repeat(64)]), "42501");
    const seen = async (uid: string) =>
      (await asUser<{ id: string }>(uid, "select id from public.agent_keys where jolly_id = $1 order by id", [jolly])).rows.map((r) => r.id);
    expect(await seen(flagged)).toEqual([makerKey.id]);
    expect(await seen(owner)).toEqual([ownerKey.id, makerKey.id].sort());
    expect(await seen(other)).toEqual([]);
  });

  it("the holder or the owner can revoke; other members get JM404", async () => {
    const { owner, jolly, flagged, member } = await seedRoles();
    const k = await mintKey(flagged, jolly);
    await expectCode(rpc(member, "revoke_agent_key", { p_key: k.id }), "JM404");
    await expectCode(rpc(member, "revoke_agent_key", { p_key: randomUUID() }), "JM404");
    await rpc(owner, "revoke_agent_key", { p_key: k.id });
    const row = (await asAdmin("select revoked_at from public.agent_keys where id = $1", [k.id])).rows[0];
    expect(row.revoked_at).toBeInstanceOf(Date);
    const own = await mintKey(flagged, jolly);
    await rpc(flagged, "revoke_agent_key", { p_key: own.id });
  });

  it("leaving the jolly deletes the holder's keys", async () => {
    const { jolly, flagged } = await seedRoles();
    const k = await mintKey(flagged, jolly);
    await asAdmin("delete from public.memberships where jolly_id = $1 and user_id = $2", [jolly, flagged]);
    expect((await asAdmin("select id from public.agent_keys where id = $1", [k.id])).rows).toEqual([]);
  });
});

describe("agent RPCs", () => {
  it("are service-role only", async () => {
    const { owner, jolly } = await seedJolly(0);
    const market = await seedMarket(owner, jolly);
    const { hash } = await mintKey(owner, jolly);
    await expectCode(
      asUser(owner, "select public.agent_resolve_market($1, $2, $3, 'x')", [hash, market, randomUUID()]),
      "42501",
    );
    await expectCode(asUser(owner, "select public.agent_whoami($1)", [hash]), "42501");
  });

  it("clients can't call the actor-taking cores or any agent_* RPC", async () => {
    const { owner, jolly } = await seedJolly(0);
    const market = await seedMarket(owner, jolly);
    const s = await marketState(market);
    const { hash, id } = await mintKey(owner, jolly);
    const path = `${jolly}/${market}/${randomUUID()}-a.png`;
    const calls: [string, unknown[]][] = [
      ["select public._resolve_market($1, $2, $3, 'x', null)", [owner, market, s.outcomes[0].id]],
      ["select public._record_evidence($1, $2, $3, 'a.png', 'image/png', 1, $4, null, null)", [owner, market, path, "a".repeat(64)]],
      ["select public._agent_actor($1)", [hash]],
      ["select public._agent_market_json($1)", [market]],
      ["select public._can_resolve_market_as($1, $2)", [market, owner]],
      ["select public._can_resolve_own_in_jolly($1, $2)", [jolly, owner]],
      ["select public.agent_list_markets($1)", [hash]],
      ["select public.agent_get_market($1, $2)", [hash, market]],
      ["select public.agent_add_evidence($1, $2, $3, 'a.png', 'image/png', 1, $4, null)", [hash, market, path, "a".repeat(64)]],
    ];
    for (const [sql, params] of calls) {
      await expectCode(asUser(owner, sql, params), "42501");
      await expectCode(asAnon(sql, params), "42501");
    }
    expect((await asAdmin("select count(*)::int as n from public.resolution_evidence where agent_key_id = $1", [id])).rows[0].n).toBe(0);
  });

  it("reject unknown, revoked and expired keys with JM401", async () => {
    const { owner, jolly } = await seedJolly(0);
    await expectCode(agent("agent_whoami", { p_key_hash: "0".repeat(64) }), "JM401");
    const revoked = await mintKey(owner, jolly);
    await rpc(owner, "revoke_agent_key", { p_key: revoked.id });
    await expectCode(agent("agent_whoami", { p_key_hash: revoked.hash }), "JM401");
    const expired = await mintKey(owner, jolly);
    await asAdmin("update public.agent_keys set expires_at = now() - interval '1 second' where id = $1", [expired.id]);
    await expectCode(agent("agent_list_markets", { p_key_hash: expired.hash }), "JM401");
  });

  it("whoami describes the key, jolly and holder and records last use", async () => {
    const { jolly, flagged } = await seedRoles();
    const k = await mintKey(flagged, jolly);
    const me = await agent<Record<string, unknown>>("agent_whoami", { p_key_hash: k.hash });
    expect(me).toMatchObject({
      key: { id: k.id, name: "Resolver bot" },
      jolly: { id: jolly, name: "Test Jolly" },
      user: { id: flagged },
      is_owner: false,
      can_resolve_own_markets: true,
    });
    const used = (await asAdmin("select last_used_at from public.agent_keys where id = $1", [k.id])).rows[0];
    expect(used.last_used_at).toBeInstanceOf(Date);
  });

  it("are confined to the key's jolly", async () => {
    const { owner, jolly } = await seedJolly(0);
    const { hash } = await mintKey(owner, jolly);
    const other = await seedJolly(0);
    const foreign = await seedMarket(other.owner, other.jolly);
    const s = await marketState(foreign);
    await expectCode(agent("agent_get_market", { p_key_hash: hash, p_market: foreign }), "JM404");
    await expectCode(agent("agent_add_evidence", evidenceArgs(hash, other.jolly, foreign)), "JM404");
    await expectCode(
      agent("agent_resolve_market", { p_key_hash: hash, p_market: foreign, p_winning_outcome: s.outcomes[0].id, p_writeup_md: "x" }),
      "JM404",
    );
  });

  it("list only open markets the holder can resolve", async () => {
    const { owner, jolly, flagged } = await seedRoles();
    const mine = await seedMarket(flagged, jolly, { p_title: "Mine" });
    const done = await seedMarket(flagged, jolly, { p_title: "Done" });
    await resolveAs(flagged, done);
    const ownerMarket = await seedMarket(owner, jolly, { p_title: "Owner's" });
    const maker = await mintKey(flagged, jolly);
    const list = await agent<{ id: string; outcomes: { label: string; q: number }[]; creator: { id: string }; evidence_count: number }[]>(
      "agent_list_markets",
      { p_key_hash: maker.hash },
    );
    expect(list.map((m) => m.id)).toEqual([mine]);
    expect(list[0]).toMatchObject({ title: "Mine", b: 25, creator: { id: flagged }, evidence_count: 0 });
    expect(list[0].outcomes.map((o) => o.label)).toEqual(["Yes", "No"]);
    const ownerKey = await mintKey(owner, jolly);
    const all = await agent<{ id: string }[]>("agent_list_markets", { p_key_hash: ownerKey.hash });
    expect(all.map((m) => m.id).sort()).toEqual([mine, ownerMarket].sort());

    const empty = await seedJolly(0);
    const emptyKey = await mintKey(empty.owner, empty.jolly);
    expect(await agent("agent_list_markets", { p_key_hash: emptyKey.hash })).toEqual([]);
  });

  it("list_closed_markets lists resolved and cancelled markets with resolution detail", async () => {
    const { owner, jolly } = await seedJolly(0);
    const resolved = await seedMarket(owner, jolly, { p_title: "Resolved" });
    const cancelled = await seedMarket(owner, jolly, { p_title: "Cancelled" });
    await seedMarket(owner, jolly, { p_title: "Still open" });
    const s = await marketState(resolved);
    await rpc(owner, "resolve_market", { p_market: resolved, p_winning_outcome: s.outcomes[0].id, p_writeup_md: "Yes per BBC." });
    await rpc(owner, "cancel_market", { p_market: cancelled, p_reason: "question void" });

    const { hash } = await mintKey(owner, jolly);
    const closed = await agent<
      {
        id: string;
        title: string;
        status: string;
        cancel_reason: string | null;
        resolution: { winning_outcome_id: string; winning_outcome_label: string } | null;
      }[]
    >("agent_list_closed_markets", { p_key_hash: hash });

    expect(closed.map((m) => m.id).sort()).toEqual([resolved, cancelled].sort());
    const byId = new Map(closed.map((m) => [m.id, m]));
    expect(byId.get(resolved)).toMatchObject({
      title: "Resolved",
      status: "resolved",
      cancel_reason: null,
      resolution: { winning_outcome_id: s.outcomes[0].id, winning_outcome_label: "Yes" },
    });
    expect(byId.get(cancelled)).toMatchObject({
      title: "Cancelled",
      status: "cancelled",
      cancel_reason: "question void",
      resolution: null,
    });
  });

  it("validate evidence: source_url scheme and path prefix", async () => {
    const { owner, jolly } = await seedJolly(0);
    const market = await seedMarket(owner, jolly);
    const { hash } = await mintKey(owner, jolly);
    await expectCode(agent("agent_add_evidence", evidenceArgs(hash, jolly, market, { p_source_url: "javascript:alert(1)" })), "JM400");
    await expectCode(agent("agent_add_evidence", evidenceArgs(hash, jolly, market, { p_source_url: `https://x.test/${"a".repeat(2000)}` })), "JM400");
    await expectCode(agent("agent_add_evidence", evidenceArgs(hash, jolly, market, { p_storage_path: `${jolly}/${randomUUID()}/x.png` })), "JM400");
    const once = evidenceArgs(hash, jolly, market, { p_source_url: null });
    expect(await agent("agent_add_evidence", once)).toBeTruthy();
    await expectCode(agent("agent_add_evidence", once), "JM409");
  });

  it("resolve requires a write-up and evidence, then settles with provenance", async () => {
    const { owner, jolly, users } = await seedJolly(2);
    const [holder, alice] = users;
    await rpc(owner, "grant_market_maker", { p_jolly: jolly, p_user: holder, p_can_resolve: true });
    const market = await seedMarket(holder, jolly);
    const { quote } = await trade(alice, market, 0, "buy", 20);
    const before = await balanceOf(alice, jolly);
    const k = await mintKey(holder, jolly);
    const s = await marketState(market);
    const resolve = (writeup: string) =>
      agent("agent_resolve_market", { p_key_hash: k.hash, p_market: market, p_winning_outcome: s.outcomes[0].id, p_writeup_md: writeup });

    await expectCode(resolve("Yes per BBC."), "JM409");
    await expectCode(resolve("   "), "JM400");
    const evidenceId = await agent<string>("agent_add_evidence", evidenceArgs(k.hash, jolly, market));
    await expectCode(
      agent("agent_resolve_market", { p_key_hash: k.hash, p_market: market, p_winning_outcome: randomUUID(), p_writeup_md: "x" }),
      "JM404",
    );
    await resolve("Yes per [BBC](https://www.bbc.co.uk/sport).");

    const r = (await asAdmin("select resolved_by, agent_key_id, writeup_md from public.resolutions where market_id = $1", [market])).rows[0];
    expect(r).toEqual({ resolved_by: holder, agent_key_id: k.id, writeup_md: "Yes per [BBC](https://www.bbc.co.uk/sport)." });
    const ev = (await asAdmin("select uploaded_by, agent_key_id, source_url from public.resolution_evidence where id = $1", [evidenceId])).rows[0];
    expect(ev).toEqual({ uploaded_by: holder, agent_key_id: k.id, source_url: "https://www.bbc.co.uk/sport" });
    expect(await balanceOf(alice, jolly)).toBeCloseTo(before + Math.round(quote.shares * 100) / 100, 2);
    await expectConserved(jolly);

    const view = await agent<Record<string, unknown>>("agent_get_market", { p_key_hash: k.hash, p_market: market });
    expect(view).toMatchObject({
      status: "resolved",
      can_resolve: true,
      evidence_count: 1,
      evidence: [{ id: evidenceId, via_agent: true, source_url: "https://www.bbc.co.uk/sport" }],
      resolution: { winning_outcome_id: s.outcomes[0].id, resolved_by: holder, via_agent: true },
    });

    await expectCode(agent("agent_add_evidence", evidenceArgs(k.hash, jolly, market)), "JM409");
    await expectCode(resolve("again"), "JM409");
  });

  it("re-check the holder's live permission on every call", async () => {
    const { owner, jolly, flagged } = await seedRoles();
    const market = await seedMarket(flagged, jolly);
    const k = await mintKey(flagged, jolly);
    await agent("agent_add_evidence", evidenceArgs(k.hash, jolly, market));
    // Re-granting without the flag disarms the same key.
    await rpc(owner, "grant_market_maker", { p_jolly: jolly, p_user: flagged, p_can_resolve: false });
    const s = await marketState(market);
    await expectCode(
      agent("agent_resolve_market", { p_key_hash: k.hash, p_market: market, p_winning_outcome: s.outcomes[0].id, p_writeup_md: "x" }),
      "JM403",
    );
    await expectCode(agent("agent_add_evidence", evidenceArgs(k.hash, jolly, market)), "JM403");
    // A disarmed key learns why (JM403), not that evidence is missing.
    const bare = await seedMarket(flagged, jolly);
    const sb = await marketState(bare);
    await expectCode(
      agent("agent_resolve_market", { p_key_hash: k.hash, p_market: bare, p_winning_outcome: sb.outcomes[0].id, p_writeup_md: "" }),
      "JM403",
    );
    expect(await agent("agent_list_markets", { p_key_hash: k.hash })).toEqual([]);
    expect(await agent("agent_get_market", { p_key_hash: k.hash, p_market: market })).toMatchObject({ can_resolve: false });
  });
});
