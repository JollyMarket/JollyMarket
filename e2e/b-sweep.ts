/**
 * Liquidity (`b`) sweep — `npm run e2e:b-sweep` (docs/e2e.md).
 *
 * One `[E2E] <runId>` Jolly with ten synthetic members and four identical binary markets that differ
 * only in `b` (5, 25, 100, 400). The same 22-trade script runs on every market through the real
 * `trade` Edge Function; each trade is checked against an independent `lmsr.ts` replay (including
 * the expected rejection of sells whose proceeds floor to 0), then the DB is re-checked read-only.
 * The report shows how far prices moved per `b`. Everything is purged and audited at the end.
 */
import path from "node:path";

import { maxSubsidy, prices, quoteBuy, quoteSell } from "@shared/lmsr";
import { B_SWEEP_FEATURES } from "./coverage";
import { ReadOnlyDb } from "./lib/db";
import { loadConfig, REPORTS_DIR } from "./lib/env";
import { Harness } from "./lib/harness";
import { newRunId } from "./lib/ids";
import { buildReport, writeReports } from "./lib/report";
import { Fixture, checkInvariants, cleanupAndAudit, cents, type MarketFx } from "./lib/synth";

const B_VALUES = [5, 25, 100, 400];
const FEATURE = ["lmsr:b-sweep"];

type Step = { user: number; side: 0 | 1 } & ({ buy: number } | { sellFraction: number });
const Y = 0;
const N = 1;
const buy = (user: number, side: 0 | 1, amount: number): Step => ({ user, side, buy: amount });
const sell = (user: number, side: 0 | 1, sellFraction: number): Step => ({ user, side, sellFraction });

const SCRIPT: Step[] = [
  buy(1, Y, 10), buy(2, Y, 10), buy(3, Y, 5), buy(4, N, 5), buy(5, Y, 10),
  buy(6, Y, 5), buy(7, N, 10), buy(8, Y, 5), buy(9, N, 5), buy(10, Y, 10),
  buy(1, Y, 10), buy(3, N, 10), buy(7, N, 10), buy(4, N, 15), sell(2, Y, 0.5),
  sell(10, Y, 1), buy(9, N, 15), buy(5, Y, 10), buy(6, N, 10), buy(8, Y, 15),
  buy(10, Y, 5), sell(10, Y, 1),
];

const describe = (s: Step, i: number) => `${i + 1}. u${String(s.user).padStart(2, "0")} ${"buy" in s ? `buy ${s.side === Y ? "YES" : "NO"} ${s.buy}` : `sell ${s.side === Y ? "YES" : "NO"} ${Math.round(s.sellFraction * 100)}%`}`;

interface Row {
  yesAfter: number | null;
  yesBefore: number;
  avgPrice: number;
  rejected: boolean;
}

async function main(): Promise<number> {
  const cfg = loadConfig();
  const runId = newRunId();
  const startedAt = new Date();
  const db = await ReadOnlyDb.connect(cfg.dbUrl);
  const h = new Harness(runId, path.join(REPORTS_DIR, runId), B_SWEEP_FEATURES);
  const fx = new Fixture(cfg, db, runId);
  const rows: Row[][] = B_VALUES.map(() => []);
  const q: number[][] = B_VALUES.map(() => [0, 0]);
  const held: number[][][] = B_VALUES.map(() => Array.from({ length: 10 }, () => [0, 0]));
  let aborted: string | null = null;
  let tables = "";
  console.log(`b-sweep ${runId}`);

  try {
    await h.step("L01", "Ten members join; one binary market per b", FEATURE, async () => {
      await fx.setup(10, { startingBalance: 100 });
      for (const b of B_VALUES) await fx.createMarket(b, `Will the b=${b} synthetic market resolve Yes?`);
      h.check("market b values", fx.markets.map((m) => m.b), B_VALUES);
      const accounts = await db.rows<{ balance: number }>("select balance::float8 as balance from public.accounts where jolly_id = $1 and kind <> 'market'", [fx.jollyId]);
      h.check("members seeded 100 each, treasury −1000", accounts.map((a) => a.balance).sort((a, b) => a - b), [-1000, ...Array(10).fill(100)]);
    }, { critical: true });

    await h.step("L02", "Same 22-trade script on every market, each trade checked against an lmsr.ts replay", FEATURE, async () => {
      for (const [i, step] of SCRIPT.entries()) {
        for (const [mi, m] of fx.markets.entries()) {
          const member = fx.members[step.user - 1];
          const yesBefore = prices(q[mi], m.b)[0];
          const label = `b=${m.b} ${describe(step, i)}`;
          const heldShares = held[mi][step.user - 1][step.side];
          const shares = "sellFraction" in step ? heldShares * step.sellFraction : 0;
          const expected = "buy" in step ? quoteBuy(q[mi], m.b, step.side, step.buy) : quoteSell(q[mi], m.b, step.side, shares);
          // A sell whose proceeds floor to 0 must be rejected with 400; everything else must be accepted.
          const expectOk = expected.tokens > 0;
          const r = await fx.trade(member, m, step.side, "buy" in step ? { buy: step.buy } : { sell: shares });
          h.check(`${label}: status`, r.status, expectOk ? 200 : 400);
          if (!expectOk || r.status !== 200) {
            rows[mi].push({ yesAfter: null, yesBefore, avgPrice: NaN, rejected: true });
            continue;
          }
          h.check(`${label}: tokens`, r.tokens, expected.tokens);
          h.check(`${label}: shares`, r.shares, expected.shares, { tol: 1e-9 });
          h.check(`${label}: price after`, r.pricesAfter, expected.pricesAfter, { tol: 1e-9 });
          q[mi] = expected.q;
          held[mi][step.user - 1][step.side] += "buy" in step ? expected.shares : -expected.shares;
          rows[mi].push({ yesAfter: expected.pricesAfter[0], yesBefore, avgPrice: expected.avgPrice, rejected: false });
        }
      }
    });

    await h.step("L03", "DB state = replay; invariants; market-maker loss ≤ b·ln 2", FEATURE, async () => {
      for (const [mi, m] of fx.markets.entries()) {
        const label = `b=${m.b}`;
        const st = await fx.state(m);
        h.check(`${label}: q = replay`, st.q, q[mi], { tol: 1e-9 });
        h.check(`${label}: prices = replay`, prices(st.q, m.b), prices(q[mi], m.b), { tol: 1e-9 });
        await checkInvariants(h, fx, m, label);
        const worst = Math.max(...st.q) - st.account; // payout if the heaviest outcome wins, minus cash collected
        h.ok(`${label}: worst-case market-maker loss ${cents(worst)} ≤ b·ln2 ${cents(maxSubsidy([0, 0], m.b))}`, worst <= maxSubsidy([0, 0], m.b) + 0.01, worst);
      }
    });

    await h.step("L04", "Liquidity ordering: larger b ⇒ smaller price moves", FEATURE, async () => {
      const mean = rows.map((rs) => {
        const done = rs.filter((r) => !r.rejected);
        return done.reduce((s, r) => s + Math.abs((r.yesAfter ?? 0) - r.yesBefore), 0) / done.length;
      });
      const first = rows.map((rs) => (rs[0].yesAfter ?? 0) - rs[0].yesBefore);
      h.ok("mean |Δp| per trade strictly decreases as b grows", mean.every((v, i) => i === 0 || v < mean[i - 1]), mean);
      h.ok("first-trade Δp strictly decreases as b grows", first.every((v, i) => i === 0 || v < first[i - 1]), first);
      tables = narrative(fx.markets, rows);
    });
  } catch (e) {
    aborted = e instanceof Error ? e.message : String(e);
  } finally {
    const { cleanup, audit } = await cleanupAndAudit(h, fx, { cleanup: "L05", audit: "L06" });
    await db.close().catch(() => undefined);
    const report = buildReport(h, { baseUrl: "(API only — no app server)", supabaseHost: new URL(cfg.supabaseUrl).host, startedAt, aborted, cleanup, audit });
    const paths = writeReports(REPORTS_DIR, report, { latest: "latest-b-sweep", title: "Liquidity (b) sweep run", extraMarkdown: tables });
    const s = report.summary;
    console.log(`run ${runId}: steps ${s.stepsPassed}/${s.steps} · checks ${s.checksPassed}/${s.checks} (${s.checksFailed} failed) · audit ${s.auditRowsLeft} rows left`);
    console.log(`report: ${path.relative(process.cwd(), paths.md)}`);
    for (const f of report.failures) console.log(`  ${f.step} ${f.label}: expected ${JSON.stringify(f.expected)}, got ${JSON.stringify(f.actual)}`);
    process.exitCode = s.checksFailed === 0 && !aborted && s.auditRowsLeft === 0 ? 0 : 1;
  }
  return process.exitCode ?? 0;
}

function narrative(markets: MarketFx[], rows: Row[][]): string {
  const f3 = (x: number | null) => (x === null ? "rejected" : x.toFixed(3));
  const out: string[] = ["## YES price after each trade", "", `| Trade | ${markets.map((m) => `b=${m.b}`).join(" | ")} |`, `|---|${markets.map(() => "---").join("|")}|`];
  SCRIPT.forEach((s, i) => out.push(`| ${describe(s, i)} | ${rows.map((rs) => f3(rs[i].yesAfter)).join(" | ")} |`));
  out.push("", "## Impact of b", "", `| | ${markets.map((m) => `b=${m.b}`).join(" | ")} |`, `|---|${markets.map(() => "---").join("|")}|`);
  const stat = (name: string, fn: (rs: Row[]) => string) => out.push(`| ${name} | ${rows.map(fn).join(" | ")} |`);
  const done = (rs: Row[]) => rs.filter((r) => !r.rejected);
  stat("First buy: YES move", (rs) => `+${((rs[0].yesAfter ?? 0) - rs[0].yesBefore).toFixed(3)}`);
  stat("Largest single-trade move", (rs) => Math.max(...done(rs).map((r) => Math.abs((r.yesAfter ?? 0) - r.yesBefore))).toFixed(3));
  stat("Mean move per trade", (rs) => (done(rs).reduce((s, r) => s + Math.abs((r.yesAfter ?? 0) - r.yesBefore), 0) / done(rs).length).toFixed(3));
  stat("YES price range", (rs) => `${Math.min(...done(rs).map((r) => r.yesAfter ?? 1)).toFixed(3)}–${Math.max(...done(rs).map((r) => r.yesAfter ?? 0)).toFixed(3)}`);
  stat("Rejected trades (sell proceeds < 0.01)", (rs) => String(rs.filter((r) => r.rejected).length));
  return out.join("\n");
}

void main().then((code) => process.exit(code));
