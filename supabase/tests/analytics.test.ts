import { describe, expect, it } from "vitest";
import { EVENT_NAMES } from "../../src/lib/analytics-catalog.ts";
import { asAdmin, asAnon, asUser, expectCode, newUser } from "./db.ts";

describe("track_event", () => {
  it("SQL allow-list matches the TypeScript catalog exactly", async () => {
    const def = (await asAdmin<{ d: string }>("select pg_get_functiondef('public.track_event(text, jsonb, text, text)'::regprocedure) as d")).rows[0].d;
    const list = def.slice(def.indexOf("not in ("), def.indexOf(") then"));
    const sqlNames = [...list.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort();
    expect(sqlNames).toEqual([...EVENT_NAMES].sort());
  });

  it("records the signed-in user server-side and accepts anon events", async () => {
    const uid = await newUser();
    const anonId = "0b0c3a6e-6a1d-4a43-9c2a-5d2a2f1a9e11";
    await asUser(uid, "select public.track_event('jolly_created', '{}'::jsonb, '/app', $1)", [anonId]);
    await asAnon("select public.track_event('landing_cta_clicked', '{\"cta\":\"hero_create\"}'::jsonb, '/', $1)", [anonId]);
    const rows = (await asAdmin("select name, user_id, props from public.analytics_events where anon_id = $1 order by id", [anonId])).rows;
    expect(rows).toEqual([
      { name: "jolly_created", user_id: uid, props: {} },
      { name: "landing_cta_clicked", user_id: null, props: { cta: "hero_create" } },
    ]);
  });

  it("rejects unknown names, non-object or oversized props, malformed anon ids", async () => {
    await expectCode(asAnon("select public.track_event('drop_tables')"), "JM400");
    await expectCode(asAnon("select public.track_event('jolly_created', '[1,2]'::jsonb)"), "23514");
    await expectCode(asAnon("select public.track_event('jolly_created', jsonb_build_object('x', repeat('a', 5000)))"), "23514");
    await expectCode(asAnon("select public.track_event('jolly_created', '{}'::jsonb, '/', 'not-a-uuid')"), "23514");
  });

  it("clients can't read or write the table directly", async () => {
    const uid = await newUser();
    await expectCode(asAnon("select * from public.analytics_events"), "42501");
    await expectCode(asUser(uid, "select * from public.analytics_events"), "42501");
    await expectCode(asUser(uid, "insert into public.analytics_events (name) values ('x')"), "42501");
  });
});
