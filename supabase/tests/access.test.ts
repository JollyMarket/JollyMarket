import { describe, expect, it } from "vitest";
import { asAdmin, asAnon, asUser, expectCode, newUser, rpc, seedJolly, seedMarket, trade } from "./db.ts";

const TABLES = [
  "jollies",
  "accounts",
  "memberships",
  "market_maker_grants",
  "markets",
  "outcomes",
  "positions",
  "trades",
  "resolutions",
  "resolution_evidence",
  "ledger_entries",
] as const;

describe("tenant isolation (RLS)", () => {
  it("members see their Jolly's rows; outsiders see none", async () => {
    const { owner, jolly, users } = await seedJolly(1);
    const market = await seedMarket(owner, jolly);
    await trade(users[0], market, 0, "buy", 5);
    const outsider = (await seedJolly(0)).owner;

    for (const t of TABLES) {
      const filter = t === "jollies" ? "id" : "jolly_id";
      const mine = await asUser(users[0], `select count(*)::int as n from public.${t} where ${filter} = $1`, [jolly]);
      const theirs = await asUser(outsider, `select count(*)::int as n from public.${t} where ${filter} = $1`, [jolly]);
      expect(theirs.rows[0].n, t).toBe(0);
      if (!["resolutions", "resolution_evidence", "market_maker_grants"].includes(t)) {
        expect(mine.rows[0].n, t).toBeGreaterThan(0);
      }
    }
  });

  it("profiles are visible only to people who share a Jolly", async () => {
    const { owner, users } = await seedJolly(1);
    const stranger = await newUser();
    const seen = await asUser(users[0], "select id from public.profiles where id = any($1)", [[owner, stranger, users[0]]]);
    expect(seen.rows.map((r) => r.id).sort()).toEqual([owner, users[0]].sort());
  });

  it("invites are visible to the creator only", async () => {
    const { owner, jolly, users } = await seedJolly(1);
    const member = await asUser(users[0], "select count(*)::int as n from public.invites where jolly_id = $1", [jolly]);
    const creator = await asUser(owner, "select count(*)::int as n from public.invites where jolly_id = $1", [jolly]);
    expect(member.rows[0].n).toBe(0);
    expect(creator.rows[0].n).toBe(1);
  });

  it("anon can read nothing directly", async () => {
    for (const t of [...TABLES, "profiles", "invites"]) {
      await expectCode(asAnon(`select 1 from public.${t} limit 1`), "42501");
    }
  });

  it("clients cannot write tables directly", async () => {
    const { owner, jolly } = await seedJolly(0);
    await expectCode(asUser(owner, "update public.accounts set balance = 1000 where jolly_id = $1", [jolly]), "42501");
    await expectCode(
      asUser(owner, "insert into public.jollies (name, creator_id) values ('x', $1)", [owner]),
      "42501",
    );
    await expectCode(asUser(owner, "select public._transfer($1, $1, $1, 1, 'grant', null)", [jolly]), "42501");
  });
});

describe("profiles", () => {
  it("uses the requested username, else the email local part, de-duplicated", async () => {
    const a = await newUser({ username: "Snowball_1" });
    const b = await newUser({}, "Snow.Ball+x@example.test");
    const c = await newUser({ username: "snowball_1" }, "z@example.test");
    const rows = (await asAdmin("select id, username from public.profiles where id = any($1)", [[a, b, c]])).rows;
    const byId = Object.fromEntries(rows.map((r) => [r.id, r.username]));
    expect(byId[a]).toBe("snowball_1");
    expect(byId[b]).toBe("snowballx");
    expect(byId[c]).toMatch(/^player(_\d{4})?$/);
  });

  it("stores trimmed, case-preserving display names with spaces and permits duplicates", async () => {
    const a = await newUser({ display_name: "  Dario A.  " });
    const b = await newUser({ display_name: "Dario A." });
    const fallback = await newUser({ username: "Snowball_1" });
    const rows = (await asAdmin("select id, username, display_name from public.profiles where id = any($1)", [[a, b, fallback]])).rows;
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(byId[a].display_name).toBe("Dario A.");
    expect(byId[b].display_name).toBe("Dario A.");
    expect(byId[a].username).not.toBe(byId[b].username);
    expect(byId[fallback].display_name).toBe("Snowball_1");
  });

  it("users may edit only their own profile, within constraints", async () => {
    const { owner, users } = await seedJolly(1);
    await asUser(owner, "update public.profiles set display_name = 'Mx Cocoa' where id = $1", [owner]);
    const other = await asUser(owner, "update public.profiles set display_name = 'hacked' where id = $1 returning id", [users[0]]);
    expect(other.rowCount).toBe(0);
    await expectCode(asUser(owner, "update public.profiles set username = 'Bad Name' where id = $1", [owner]), "23514");
    await expectCode(asUser(owner, "update public.profiles set display_name = '  \t  ' where id = $1", [owner]), "23514");
    await expectCode(asUser(owner, "update public.profiles set display_name = repeat('x', 61) where id = $1", [owner]), "23514");
    await expectCode(asUser(owner, "update public.profiles set display_name = null where id = $1", [owner]), "23502");
    await expectCode(asUser(owner, "update public.profiles set created_at = now() where id = $1", [owner]), "42501");
  });
});

describe("evidence storage paths", () => {
  it("members read; only creator/author write while open; malformed paths are denied", async () => {
    const { owner, jolly, users } = await seedJolly(1);
    const market = await seedMarket(owner, jolly);
    const path = `${jolly}/${market}/shot.png`;
    const outsider = await newUser();
    const can = async (uid: string, fn: string, p: string) =>
      (await asUser(uid, `select public.${fn}($1) as ok`, [p])).rows[0].ok;

    expect(await can(users[0], "evidence_path_readable", path)).toBe(true);
    expect(await can(outsider, "evidence_path_readable", path)).toBe(false);
    expect(await can(owner, "evidence_path_writable", path)).toBe(true);
    expect(await can(users[0], "evidence_path_writable", path)).toBe(false);
    expect(await can(owner, "evidence_path_writable", `${jolly}/${market}/`)).toBe(false);
    expect(await can(owner, "evidence_path_writable", `not-a-uuid/${market}/x.png`)).toBe(false);
    expect(await can(owner, "evidence_path_readable", "../etc/passwd")).toBe(false);

    const other = await seedJolly(0);
    expect(await can(owner, "evidence_path_writable", `${other.jolly}/${market}/x.png`)).toBe(false);
  });

  it("add_resolution_evidence validates the path prefix and role", async () => {
    const { owner, jolly, users } = await seedJolly(1);
    const market = await seedMarket(owner, jolly);
    const args = {
      p_market: market,
      p_storage_path: `${jolly}/${market}/a.png`,
      p_file_name: "a.png",
      p_content_type: "image/png",
      p_size_bytes: 10,
      p_sha256: "A".repeat(64),
    };
    expect(await rpc(owner, "evidence_path_orphaned", { p_name: args.p_storage_path })).toBe(true);
    expect(await rpc(owner, "add_resolution_evidence", args)).toBeTruthy();
    // Once recorded, evidence can't be deleted; members never could.
    expect(await rpc(owner, "evidence_path_orphaned", { p_name: args.p_storage_path })).toBe(false);
    expect(await rpc(users[0], "evidence_path_orphaned", { p_name: `${jolly}/${market}/c.png` })).toBe(false);
    await expectCode(rpc(users[0], "add_resolution_evidence", { ...args, p_storage_path: `${jolly}/${market}/b.png` }), "JM403");
    await expectCode(rpc(owner, "add_resolution_evidence", { ...args, p_storage_path: `${jolly}/other/b.png` }), "JM400");
  });
});
