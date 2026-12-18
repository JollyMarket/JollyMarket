/**
 * Concurrency, saturation and cent-boundary stress run — `npm run e2e:stress` (docs/e2e.md).
 *
 * One `[E2E] <runId>` Jolly with ten synthetic members (owner 100 tokens, the rest 2000 so they can
 * drive prices to the extremes) and six markets (`b` = 25, 25, 25, 1, 5, 5×3-outcome). Everything goes
 * through the real `trade` Edge Function and RPCs; expectations come from `lmsr.ts` replays and
 * read-only SQL. Sections:
 *   X02–X05  parallel buys / double-spend / oversell / mixed storm  (optimistic concurrency)
 *   X06      cent boundaries (0.01 round trip, exact-balance buy, share epsilon)
 *   X07–X09  saturation: prices underflowing to 0/1 at b = 1 and 5, then trades on both sides
 *   X10      resolve and cancel the stressed markets (payouts, refunds, sweep)
 * Everything is purged and audited at the end.
 */
import path from "node:path";

import { maxSubsidy, prices, quoteBuy, roundTokens } from "@shared/lmsr";
import { STRESS_FEATURES } from "./coverage";
import { ReadOnlyDb } from "./lib/db";
import { loadConfig, REPORTS_DIR } from "./lib/env";
import { Harness } from "./lib/harness";
import { newRunId } from "./lib/ids";
import { buildReport, writeReports } from "./lib/report";
import { Fixture, cents, checkInvariants, checkJollyMoney, cleanupAndAudit, type MarketFx, type Member, type TradeResult } from "./lib/synth";

/** Small seeded PRNG so a storm's request mix is reproducible (server timing still isn't). */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Probe {
  market: string;
  label: string;
  status: number;
  code?: string;
  error?: string;
  tokens?: number;
  shares?: number;
  prices?: number[];
}

async function main(): Promise<number> {
  const cfg = loadConfig();
  const runId = newRunId();
  const startedAt = new Date();
  const db = await ReadOnlyDb.connect(cfg.dbUrl);
  const h = new Harness(runId, path.join(REPORTS_DIR, runId), STRESS_FEATURES);
  const fx = new Fixture(cfg, db, runId);
  let aborted: string | null = null;
  const probes: Probe[] = [];
  const rounds: string[] = [];
  const notes: string[] = [];
  const mk: Record<string, MarketFx> = {};
  console.log(`stress ${runId}`);

  /** Runs one trade, then checks it leaves exactly the state change its status implies. */
  async function probe(m: MarketFx, name: string, label: string, who: Member, outcome: number, req: { buy: number } | { sell: number }): Promise<TradeResult> {
    const before = await fx.state(m);
    const r = await fx.trade(who, m, outcome, req);
    const after = await fx.state(m);
    const tag = `${name}: ${label}`;
    probes.push({ market: name, label, status: r.status, code: r.code, error: r.error, tokens: r.tokens, shares: r.shares, prices: r.pricesAfter });
    h.ok(`${tag}: no server error (got ${r.status})`, [200, 400, 402, 409].includes(r.status), r);
    if (r.status === 200) {
      const p = r.pricesAfter ?? [];
      h.ok(`${tag}: finite positive tokens and shares`, Number.isFinite(r.tokens) && Number.isFinite(r.shares) && (r.tokens ?? 0) > 0 && (r.shares ?? 0) > 0, r);
      h.ok(`${tag}: prices finite, in [0,1], sum to 1`, p.length === m.outcomeIds.length && p.every((x) => Number.isFinite(x) && x >= 0 && x <= 1) && Math.abs(p.reduce((s, x) => s + x, 0) - 1) < 1e-9, p);
      h.check(`${tag}: version + 1`, after.version, before.version + 1);
      const delta = after.q.map((v, i) => v - before.q[i]);
      const want = m.outcomeIds.map((_, i) => (i === outcome ? ("buy" in req ? 1 : -1) * (r.shares ?? 0) : 0));
      h.check(`${tag}: q moves only on the traded outcome, by the shares`, delta, want, { tol: 1e-7 });
    } else {
      h.check(`${tag}: rejection leaves version and q untouched`, { version: after.version, q: after.q }, { version: before.version, q: before.q });
    }
    return r;
  }

  try {
    await h.step("X01", "Ten members join; six markets", ["lmsr:saturation"], async () => {
      await fx.setup(10, { startingBalance: 2000 });
      mk.conc = await fx.createMarket(25, "Concurrency: parallel buys");
      mk.conc2 = await fx.createMarket(25, "Concurrency: double-spend and oversell");
      mk.dust = await fx.createMarket(25, "Cent boundaries");
      mk.sat1 = await fx.createMarket(1, "Saturation b=1");
      mk.sat5 = await fx.createMarket(5, "Saturation b=5");
      mk.sat3 = await fx.createMarket(5, "Saturation b=5, three outcomes", ["Alpha", "Beta", "Gamma"]);
      h.check("market b values", fx.markets.map((m) => m.b), [25, 25, 25, 1, 5, 5]);
      const bal = await Promise.all(fx.members.map((m) => fx.balance(m)));
      h.check("owner 100, members 2000", bal, [100, ...Array(9).fill(2000)]);
    }, { critical: true });

    const traders = fx.members.slice(1); // u02..u10

    // ---- X02 parallel buys on one market ------------------------------------------------------
    await h.step("X02", "9 members buy 5 YES at the same instant, three rounds", ["inv:concurrent-buys", "edge:trade-stale-retry"], async () => {
      const wins: { who: Member; r: TradeResult }[] = [];
      for (let round = 1; round <= 3; round++) {
        const rs = await Promise.all(traders.map(async (who) => ({ who, r: await fx.trade(who, mk.conc, 0, { buy: 5 }) })));
        const ok = rs.filter((x) => x.r.status === 200);
        const busy = rs.filter((x) => x.r.status === 409);
        h.ok(`round ${round}: every response is 200 or 409 (busy)`, ok.length + busy.length === rs.length, rs.map((x) => x.r.status));
        h.ok(`round ${round}: at least one trade committed`, ok.length >= 1, rs.map((x) => x.r.status));
        rounds.push(`| ${round} | ${ok.length} | ${busy.length} | ${Math.max(...rs.map((x) => x.r.ms))} |`);
        wins.push(...ok);
      }
      // Buys of one outcome are monotone, so price-after orders the commits: replaying them serially must reproduce every response.
      const serial = [...wins].sort((a, b) => (a.r.pricesAfter?.[0] ?? 0) - (b.r.pricesAfter?.[0] ?? 0));
      let q = [0, 0];
      let mismatches = 0;
      for (const { r } of serial) {
        const e = quoteBuy(q, 25, 0, 5);
        if (Math.abs((r.shares ?? NaN) - e.shares) > 1e-9 || Math.abs((r.pricesAfter?.[0] ?? NaN) - e.pricesAfter[0]) > 1e-9) mismatches++;
        q = e.q;
      }
      h.check("committed buys equal a serial replay ordered by price (shares and prices)", mismatches, 0);
      const st = await fx.state(mk.conc);
      h.check("version = number of successful buys", st.version, wins.length);
      h.check("q[Yes] = Σ shares of successful buys", st.q[0], wins.reduce((s, x) => s + (x.r.shares ?? 0), 0), { tol: 1e-9 });
      for (const who of traders) {
        const n = wins.filter((x) => x.who === who).length;
        h.check(`${who.label}: balance = 2000 − 5 × successes (409s cost nothing)`, await fx.balance(who), 2000 - 5 * n);
      }
      await checkInvariants(h, fx, mk.conc, "conc");
    });

    // ---- X03 double spend ---------------------------------------------------------------------
    await h.step("X03", "One member fires 6 parallel 30-token buys with 100 tokens", ["inv:double-spend"], async () => {
      const who = fx.owner;
      const b0 = await fx.balance(who);
      const rs = await Promise.all(Array.from({ length: 6 }, () => fx.trade(who, mk.conc2, 0, { buy: 30 })));
      const ok = rs.filter((r) => r.status === 200);
      h.ok("statuses ⊂ {200, 402, 409}", rs.every((r) => [200, 402, 409].includes(r.status)), rs.map((r) => r.status));
      h.ok(`at most ⌊${b0}/30⌋ = ${Math.floor(b0 / 30)} succeed`, ok.length <= Math.floor(b0 / 30) && ok.length >= 1, rs.map((r) => r.status));
      const b1 = await fx.balance(who);
      h.check("balance = start − 30 × successes", b1, cents(b0 - 30 * ok.length));
      h.ok("balance never negative", b1 >= 0, b1);
    });

    // ---- X04 oversell -------------------------------------------------------------------------
    await h.step("X04", "One member fires 5 parallel sells of 40% of a position", ["inv:oversell"], async () => {
      const who = traders[0];
      const buyRes = await fx.trade(who, mk.conc2, 0, { buy: 20 });
      h.check("setup buy", buyRes.status, 200);
      const H = await fx.held(who, mk.conc2, 0);
      const b0 = await fx.balance(who);
      const rs = await Promise.all(Array.from({ length: 5 }, () => fx.trade(who, mk.conc2, 0, { sell: 0.4 * H })));
      const ok = rs.filter((r) => r.status === 200);
      h.ok("statuses ⊂ {200, 400, 409}", rs.every((r) => [200, 400, 409].includes(r.status)), rs.map((r) => r.status));
      h.ok("1 or 2 sells succeed (3 would be 120% of the position)", ok.length >= 1 && ok.length <= 2, rs.map((r) => r.status));
      h.check("position = held − Σ sold", await fx.held(who, mk.conc2, 0), H - ok.reduce((s, r) => s + (r.shares ?? 0), 0), { tol: 1e-7 });
      h.check("balance = start + Σ proceeds", await fx.balance(who), cents(b0 + ok.reduce((s, r) => s + (r.tokens ?? 0), 0)));
      await checkInvariants(h, fx, mk.conc2, "conc2");
    });

    // ---- X05 mixed storm ----------------------------------------------------------------------
    await h.step("X05", "Mixed buy/sell storm on both outcomes, 9 members × 3 waves", ["inv:storm"], async () => {
      const rand = mulberry32(20261218);
      const tally = { 200: 0, 400: 0, 402: 0, 409: 0, other: 0 };
      for (let wave = 1; wave <= 3; wave++) {
        const plans = await Promise.all(
          traders.map(async (who) => {
            const side = rand() < 0.5 ? 0 : 1;
            const held = await fx.held(who, mk.conc, side);
            if (rand() < 0.3 && held > 0) return { who, side, req: { sell: held * (0.3 + 0.7 * rand()) } };
            return { who, side, req: { buy: 1 + Math.floor(rand() * 8) } };
          }),
        );
        const rs = await Promise.all(plans.map((p) => fx.trade(p.who, mk.conc, p.side, p.req)));
        for (const r of rs) tally[(r.status in tally ? r.status : "other") as keyof typeof tally]++;
        h.ok(`wave ${wave}: no 5xx`, rs.every((r) => r.status < 500), rs.map((r) => r.status));
      }
      notes.push(`Storm responses: ${JSON.stringify(tally)}.`);
      h.check("no unexpected statuses", tally.other, 0);
      await checkInvariants(h, fx, mk.conc, "conc after storm");
    });

    // ---- X06 cent boundaries ------------------------------------------------------------------
    await h.step("X06", "Cent boundaries: 0.01 round trip, dust sell, share epsilon, exact-balance buy", ["lmsr:dust"], async () => {
      const [, , , u4, u5, u6] = fx.members;
      // 0.01 round trip at an unchanged price returns exactly 0.01.
      const q0 = (await fx.state(mk.dust)).q;
      const b1 = await fx.trade(u4, mk.dust, 0, { buy: 0.01 });
      h.check("buy 0.01: status", b1.status, 200);
      const back = await fx.trade(u4, mk.dust, 0, { sell: await fx.held(u4, mk.dust, 0) });
      h.check("sell it straight back: status", back.status, 200);
      h.check("sell it straight back: proceeds = 0.01", back.tokens, 0.01);
      h.check("market q returns to start", (await fx.state(mk.dust)).q, q0, { tol: 1e-9 });

      // A sell worth < 1 cent is refused, not rounded up.
      h.check("buy 1: status", (await fx.trade(u5, mk.dust, 0, { buy: 1 })).status, 200);
      const dust = await fx.trade(u5, mk.dust, 0, { sell: 1e-6 });
      h.check("sell 1e-6 shares: status (proceeds floor to 0)", dust.status, 400);
      // Selling "everything" with float noise (+1e-10) snaps to the exact holding; +1e-6 is refused.
      const held = await fx.held(u5, mk.dust, 0);
      const snap = await fx.trade(u5, mk.dust, 0, { sell: held + 1e-10 });
      h.check("sell held + 1e-10: status", snap.status, 200);
      h.check("sell held + 1e-10: sells exactly the holding", snap.shares, held, { tol: 1e-12 });
      h.check("position is now 0", await fx.held(u5, mk.dust, 0), 0);
      h.check("sell again with nothing held: status", (await fx.trade(u5, mk.dust, 0, { sell: 1 })).status, 409);
      await fx.trade(u5, mk.dust, 0, { buy: 1 });
      const heldAgain = await fx.held(u5, mk.dust, 0);
      h.check("sell held + 1e-6: status", (await fx.trade(u5, mk.dust, 0, { sell: heldAgain + 1e-6 })).status, 409);
      h.check("position untouched by the refused sell", await fx.held(u5, mk.dust, 0), heldAgain);

      // Exact-balance buy empties the account; one cent more is refused with no side effects.
      const bal = await fx.balance(fx.owner);
      h.check("exact-balance buy: status", (await fx.trade(fx.owner, mk.dust, 0, { buy: bal })).status, 200);
      h.check("balance is exactly 0.00", await fx.balance(fx.owner), 0);
      const st = await fx.state(mk.dust);
      h.check("buy 0.01 with 0.00: status", (await fx.trade(fx.owner, mk.dust, 1, { buy: 0.01 })).status, 402);
      const bal6 = await fx.balance(u6);
      const over = await fx.trade(u6, mk.dust, 1, { buy: cents(bal6 + 0.01) });
      h.check("buy balance + 0.01: status", over.status, 402);
      const st2 = await fx.state(mk.dust);
      h.check("402s leave version and q untouched", { v: st2.version, q: st2.q }, { v: st.version, q: st.q });
      h.check("402 leaves the balance untouched", await fx.balance(u6), bal6);
      h.check("sub-cent amount: status", (await fx.trade(u6, mk.dust, 0, { buy: 0.001 })).status, 400);
      await checkInvariants(h, fx, mk.dust, "dust");
    });

    // ---- X07–X09 saturation -------------------------------------------------------------------
    const [, , , u4, u5, u6, u7, u8, u9] = fx.members;

    await h.step("X07", "Saturation b=1: one 900-token buy takes NO to exactly 0, probe both sides, sell back across the curve", ["lmsr:saturation"], async () => {
      const m = mk.sat1;
      // A single trade from 0.50: the q gap (≈ 900) exceeds exp's underflow limit (≈ 745 · b), so p(NO) is exactly 0.
      const big = await probe(m, "b=1", "u06 buy YES 900 from 0.50", u6, 0, { buy: 900 });
      h.check("the 900-token buy is accepted", big.status, 200);
      h.check("prices are exactly [1, 0]", prices((await fx.state(m)).q, 1), [1, 0]);
      await probe(m, "b=1", "u07 buy YES 1 at price 1", u7, 0, { buy: 1 });
      await probe(m, "b=1", "u07 buy NO 0.01 at price 0", u7, 1, { buy: 0.01 });
      await probe(m, "b=1", "u08 buy NO 1 at price 0", u8, 1, { buy: 1 });
      await probe(m, "b=1", "u06 sell 1e-6 YES (dust at price 1)", u6, 0, { sell: 1e-6 });
      const half = await probe(m, "b=1", "u06 sell 50% of YES at price 1", u6, 0, { sell: 0.5 * (await fx.held(u6, m, 0)) });
      const rest = await probe(m, "b=1", "u06 sell the rest of YES", u6, 0, { sell: await fx.held(u6, m, 0) });
      const back = (half.tokens ?? 0) + (rest.tokens ?? 0);
      h.ok(`round trip across the whole curve returns the 900 stake, never more (got ${back})`, back <= 900 && back >= 899.98, back);
      h.check("prices return to 50/50", prices((await fx.state(m)).q, 1), [0.5, 0.5], { tol: 1e-9 });
      await checkInvariants(h, fx, m, "sat b=1");
    });

    await h.step("X08", "Saturation b=5: ramp to 1 − 1e-60, buy the near-impossible side, swing back", ["lmsr:saturation"], async () => {
      const m = mk.sat5;
      await probe(m, "b=5", "u04 buy YES 25", u4, 0, { buy: 25 });
      await probe(m, "b=5", "u05 buy YES 100", u5, 0, { buy: 100 });
      await probe(m, "b=5", "u06 buy YES 700", u6, 0, { buy: 700 });
      notes.push(`b=5 after the ramp: prices = ${JSON.stringify(prices((await fx.state(m)).q, 5))}.`);
      await probe(m, "b=5", "u07 buy YES 1 at price ≈ 1", u7, 0, { buy: 1 });
      await probe(m, "b=5", "u07 buy NO 0.01 at price ≈ 1e-61 (huge leverage)", u7, 1, { buy: 0.01 });
      await probe(m, "b=5", "u07 buy NO 5", u7, 1, { buy: 5 });
      await probe(m, "b=5", "u04 sell 50% of YES", u4, 0, { sell: 0.5 * (await fx.held(u4, m, 0)) });
      await probe(m, "b=5", "u08 buy NO 1000 (swing the price to the other side)", u8, 1, { buy: 1000 });
      notes.push(`b=5 after the swing: prices = ${JSON.stringify(prices((await fx.state(m)).q, 5))}.`);
      await probe(m, "b=5", "u09 buy YES 1 at the flipped price", u9, 0, { buy: 1 });
      await probe(m, "b=5", "u07 sell all NO", u7, 1, { sell: await fx.held(u7, m, 1) });
      await checkInvariants(h, fx, m, "sat b=5");
    });

    await h.step("X09", "Saturation, 3 outcomes b=5: Alpha → 1, trade Gamma/Beta/Alpha at the extremes", ["lmsr:saturation"], async () => {
      const m = mk.sat3;
      await probe(m, "b=5×3", "u04 buy Alpha 700", u4, 0, { buy: 700 });
      notes.push(`3-outcome after the ramp: prices = ${JSON.stringify(prices((await fx.state(m)).q, 5))}.`);
      await probe(m, "b=5×3", "u05 buy Gamma 1 at price ≈ 1e-60", u5, 2, { buy: 1 });
      await probe(m, "b=5×3", "u06 buy Beta 0.01", u6, 1, { buy: 0.01 });
      await probe(m, "b=5×3", "u07 buy Alpha 1 at price ≈ 1", u7, 0, { buy: 1 });
      await probe(m, "b=5×3", "u04 sell 10% of Alpha", u4, 0, { sell: 0.1 * (await fx.held(u4, m, 0)) });
      await probe(m, "b=5×3", "u05 sell all Gamma", u5, 2, { sell: await fx.held(u5, m, 2) });
      await checkInvariants(h, fx, m, "sat 3-outcome");
    });

    // ---- X10 settlement -----------------------------------------------------------------------
    type Plan = { m: MarketFx; name: string; action: "resolve" | "cancel"; winner?: number };
    const plans: Plan[] = [
      { m: mk.sat1, name: "sat b=1", action: "resolve", winner: 0 },
      { m: mk.sat5, name: "sat b=5", action: "resolve", winner: 1 },
      { m: mk.conc, name: "conc", action: "resolve", winner: 0 },
      { m: mk.dust, name: "dust", action: "resolve", winner: 1 },
      { m: mk.sat3, name: "sat 3-outcome", action: "cancel" },
      { m: mk.conc2, name: "conc2", action: "cancel" },
    ];
    await h.step("X10", "Resolve four and cancel two of the stressed markets", ["settle:saturated"], async () => {
      for (const { m, name, action, winner } of plans) {
        const bal = await Promise.all(fx.members.map(async (u) => [u.id, await fx.balance(u)] as const));
        const treasury = (await db.one<{ b: number }>("select balance::float8 as b from public.accounts where jolly_id = $1 and kind = 'treasury'", [fx.jollyId])).b;
        const st = await fx.state(m);
        const pos = await db.rows<{ user_id: string; outcome_id: string; shares: number }>("select user_id, outcome_id, shares from public.positions where market_id = $1 and shares > 0", [m.id]);
        const net = await db.rows<{ user_id: string; net: number }>("select user_id, sum(cost)::float8 as net from public.trades where market_id = $1 group by user_id", [m.id]);
        const expected = new Map<string, number>();
        let paid = 0;
        if (action === "resolve") {
          for (const p of pos.filter((x) => x.outcome_id === m.outcomeIds[winner!])) {
            const pay = roundTokens(p.shares);
            expected.set(p.user_id, pay);
            paid += pay;
          }
        } else {
          for (const n of net) {
            const refund = Math.max(0, cents(n.net));
            if (refund > 0) expected.set(n.user_id, refund);
            paid += refund;
          }
        }
        const rpc =
          action === "resolve"
            ? await fx.owner.client.rpc("resolve_market", { p_market: m.id, p_winning_outcome: m.outcomeIds[winner!], p_writeup_md: "Synthetic stress resolution." })
            : await fx.owner.client.rpc("cancel_market", { p_market: m.id, p_reason: "Synthetic stress cancellation." });
        h.check(`${name}: ${action} succeeds`, rpc.error?.message ?? null, null);
        if (rpc.error) continue;
        for (const [uid, before] of bal) {
          const label = fx.members.find((u) => u.id === uid)!.label;
          h.check(`${name}: ${label} balance change = ${action === "resolve" ? "round(shares, 2)" : "max(0, net cost)"}`, cents((await fx.balance(fx.members.find((u) => u.id === uid)!)) - before), cents(expected.get(uid) ?? 0), { tol: 0.005 });
        }
        const after = await fx.state(m);
        h.check(`${name}: status`, after.status, action === "resolve" ? "resolved" : "cancelled");
        const left = await db.one<{ n: number }>("select count(*)::int as n from public.positions where market_id = $1 and shares > 0", [m.id]);
        h.check(`${name}: no open positions`, left.n, 0);
        const treasuryAfter = (await db.one<{ b: number }>("select balance::float8 as b from public.accounts where jolly_id = $1 and kind = 'treasury'", [fx.jollyId])).b;
        h.check(`${name}: treasury absorbs the remainder (cash − paid out)`, cents(treasuryAfter - treasury), cents(st.account - paid), { tol: 0.005 });
        if (action === "resolve") {
          const loss = paid - st.account;
          const bound = maxSubsidy(st.q0, m.b) + 0.005 * (expected.size + 1);
          h.ok(`${name}: market-maker loss ${cents(loss)} ≤ subsidy bound ${cents(bound)}`, loss <= bound, loss);
        }
        await checkInvariants(h, fx, m, name, { settled: true });
        notes.push(`${name} ${action}: cash ${cents(st.account)}, paid ${cents(paid)} to ${expected.size} holder(s), treasury Δ ${cents(treasuryAfter - treasury)}.`);
      }
    });

    await h.step("X11", "Final money invariants across the whole Jolly", ["inv:storm"], async () => {
      await checkJollyMoney(h, fx, "final");
      const open = await db.one<{ n: number }>("select count(*)::int as n from public.positions where jolly_id = $1 and shares > 0", [fx.jollyId]);
      h.check("no open positions anywhere", open.n, 0);
      const mm = await db.one<{ n: number }>("select count(*)::int as n from public.accounts a join public.markets m on m.account_id = a.id where m.jolly_id = $1 and a.balance <> 0", [fx.jollyId]);
      h.check("every market account is 0", mm.n, 0);
    });
  } catch (e) {
    aborted = e instanceof Error ? e.message : String(e);
  } finally {
    const { cleanup, audit } = await cleanupAndAudit(h, fx, { cleanup: "X12", audit: "X13" });
    await db.close().catch(() => undefined);
    const report = buildReport(h, { baseUrl: "(API only — no app server)", supabaseHost: new URL(cfg.supabaseUrl).host, startedAt, aborted, cleanup, audit });
    const extra = narrative(rounds, probes, notes);
    const paths = writeReports(REPORTS_DIR, report, { latest: "latest-stress", title: "Concurrency and saturation stress run", extraMarkdown: extra });
    const s = report.summary;
    console.log(`run ${runId}: steps ${s.stepsPassed}/${s.steps} · checks ${s.checksPassed}/${s.checks} (${s.checksFailed} failed) · audit ${s.auditRowsLeft} rows left`);
    console.log(`report: ${path.relative(process.cwd(), paths.md)}`);
    for (const f of report.failures) console.log(`  ${f.step} ${f.label}: expected ${JSON.stringify(f.expected)}, got ${JSON.stringify(f.actual)}`);
    process.exitCode = s.checksFailed === 0 && !aborted && s.auditRowsLeft === 0 ? 0 : 1;
  }
  return process.exitCode ?? 0;
}

function narrative(rounds: string[], probes: Probe[], notes: string[]): string {
  const f = (x: number | undefined) => (x === undefined ? "—" : Number.isInteger(x) || Math.abs(x) >= 0.01 ? x.toLocaleString("en", { maximumFractionDigits: 4 }) : x.toExponential(2));
  const out = ["## Parallel buys (X02): 9 members, 5 tokens each, same instant", "", "| Round | Committed | Busy (409) | Slowest ms |", "|---|---|---|---|", ...rounds, ""];
  out.push("## Saturation probes (X07–X09)", "", "| Market | Trade | Status | Code | Tokens | Shares | Prices after | Message |", "|---|---|---|---|---|---|---|---|");
  for (const p of probes) {
    out.push(`| ${p.market} | ${p.label} | ${p.status} | ${p.code ?? ""} | ${f(p.tokens)} | ${f(p.shares)} | ${p.prices ? p.prices.map((x) => (x === 0 || x === 1 ? String(x) : x.toExponential(2))).join(" / ") : "—"} | ${(p.error ?? "").replace(/\|/g, "\\|")} |`);
  }
  out.push("", "## Notes", "", ...notes.map((n) => `- ${n}`));
  return out.join("\n");
}

void main().then((code) => process.exit(code));
