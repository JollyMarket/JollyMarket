import { describe, expect, it } from "vitest";

const ANON = "5e1f6c2a-0000-4000-8000-00000000e2e0";
import { asAdmin, asService, asUser, expectCode, expectConserved, newUser, rpc, seedJolly, seedMarket, trade } from "./db.ts";

async function synthetic() {
  const owner = await newUser({}, `e2e+run1-owner-${Math.random().toString(36).slice(2, 8)}@jollymarket.fyi`);
  const member = await newUser({}, `e2e+run1-member-${Math.random().toString(36).slice(2, 8)}@jollymarket.fyi`);
  const jolly = await rpc<string>(owner, "create_jolly", { p_name: "[E2E] run1" });
  const code = (await asUser<{ code: string }>(owner, "select code from public.create_invite($1)", [jolly])).rows[0].code;
  await rpc(member, "accept_invite", { p_code: code });
  const market = await seedMarket(owner, jolly);
  await trade(member, market, 0, "buy", 10);
  await asUser(member, "select public.track_event('jolly_created')");
  await asUser(member, "select public.track_event('landing_cta_clicked', '{}'::jsonb, '/', $1)", [ANON]);
  return { owner, member, jolly };
}

describe("synthetic purge", () => {
  it("removes an [E2E] Jolly with its ledger, then its users, leaving nothing behind", async () => {
    const { owner, member, jolly } = await synthetic();
    const bystander = await seedJolly(1);

    await expectCode(asService("select public.purge_synthetic_users($1)", [[owner, member]]), "JM409");
    const res = (await asService<{ r: { deleted: boolean; ledger_entries: number } }>("select public.purge_synthetic_jolly($1) as r", [jolly])).rows[0].r;
    expect(res.deleted).toBe(true);
    expect(res.ledger_entries).toBeGreaterThan(0);
    const n = (await asService<{ n: number }>("select public.purge_synthetic_users($1, $2) as n", [[owner, member], [ANON]])).rows[0].n;
    expect(n).toBe(2);

    const left = (
      await asAdmin(
        `select (select count(*) from public.jollies where id = $1)::int jollies,
                (select count(*) from public.accounts where jolly_id = $1)::int accounts,
                (select count(*) from public.ledger_entries where jolly_id = $1)::int ledger,
                (select count(*) from public.profiles where id = any($2))::int profiles,
                (select count(*) from auth.users where id = any($2))::int users,
                (select count(*) from public.analytics_events where user_id = any($2) or anon_id = $3)::int events`,
        [jolly, [owner, member], ANON],
      )
    ).rows[0];
    expect(left).toEqual({ jollies: 0, accounts: 0, ledger: 0, profiles: 0, users: 0, events: 0 });
    await expectConserved(bystander.jolly);
    expect((await asService<{ r: { deleted: boolean } }>("select public.purge_synthetic_jolly($1) as r", [jolly])).rows[0].r.deleted).toBe(false);
  });

  it("refuses a spoofed [E2E] jolly whose creator is not a synthetic user", async () => {
    const spoof = await newUser({}, "real-person@example.test");
    const jolly = await rpc<string>(spoof, "create_jolly", { p_name: "[E2E] impostor" });
    await expectCode(asService("select public.purge_synthetic_jolly($1)", [jolly]), "JM403");
    expect((await asAdmin<{ n: number }>("select count(*)::int as n from public.jollies where id = $1", [jolly])).rows[0].n).toBe(1);
  });

  it("refuses real Jollies and real users, and is service-role only", async () => {
    const real = await seedJolly(0);
    await expectCode(asService("select public.purge_synthetic_jolly($1)", [real.jolly]), "JM403");
    await expectCode(asService("select public.purge_synthetic_users($1)", [[real.owner]]), "JM403");
    await expectCode(asUser(real.owner, "select public.purge_synthetic_jolly($1)", [real.jolly]), "42501");
    // The ledger is still append-only outside a purge, even for the service role.
    await expectCode(asService("delete from public.ledger_entries where jolly_id = $1", [real.jolly]), "JM403");
  });
});
