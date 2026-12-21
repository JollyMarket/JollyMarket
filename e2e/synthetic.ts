/**
 * Synthetic end-to-end correctness suite (docs/e2e.md).
 *
 *   npm run e2e:synthetic                     # full scenario against E2E_BASE_URL
 *   npm run e2e:cleanup -- <runId>            # remove one run's rows + objects, then audit
 *   npm run e2e:cleanup -- --sweep [--hours N] # find and purge leftovers older than N hours
 *
 * Real UI through headless Playwright; independent expectations recomputed from read-only SQL
 * plus lmsr.ts / standings.ts. Service role is only used for Storage removal and the purge RPCs.
 */
import path from "node:path";

import type { Browser } from "playwright";
import { FunctionsHttpError } from "@supabase/supabase-js";
import {
  DEFAULT_B,
  cost,
  initialQ,
  maxSubsidy,
  priceHistory,
  prices,
  quoteBuy,
  quoteSell,
  roundTokens,
} from "@shared/lmsr";
import { currentStandings } from "@/lib/standings";
import { formatPrice, formatShares, formatTokens } from "@/lib/format";
import { auditRun, cleanupRun, discoverRun, leftoverRunIds, purgeStrays, type AuditRow, type CleanupResult } from "./lib/admin";
import { FEATURES } from "./coverage";
import { JollyQueries, ReadOnlyDb, type AccountRow, type OutcomeRow, type PositionRow } from "./lib/db";
import { loadConfig, REPORTS_DIR, type Config } from "./lib/env";
import { AbortRun, Harness, type StepOptions } from "./lib/harness";
import { RUN_ID_RE, anonIdOf, assertRunId, jollyName, newRunId, type Persona } from "./lib/ids";
import { sha256Hex, solidPng } from "./lib/png";
import { buildReport, writeReports } from "./lib/report";
import { hydrated, launch, newActor, nodeClient, openBoard, tracking, type Actor } from "./lib/ui";

type MarketKey = "binary" | "multi" | "cancel";

interface RunState {
  jollyId: string | null;
  markets: Partial<Record<MarketKey, string>>;
  userIds: Partial<Record<Persona, string>>;
  tradeCount: number;
}

const EXPECTED_ACTORS: readonly Persona[] = ["owner", "alice", "bob", "carol", "outsider"];

// ---------------------------------------------------------------------------------------------
// CLI

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log("usage: tsx e2e/synthetic.ts [<runId> | --cleanup <runId> | --sweep [--hours N]]");
    return;
  }
  const cfg = loadConfig();
  if (argv.includes("--sweep")) {
    const i = argv.indexOf("--hours");
    const hours = i >= 0 ? Number(argv[i + 1]) : 24;
    if (!Number.isFinite(hours) || hours < 0) throw new Error("--hours must be a non-negative number");
    process.exitCode = await sweep(cfg, hours);
    return;
  }
  const cleanupIdx = argv.indexOf("--cleanup");
  const cleanupRunId = cleanupIdx >= 0 ? argv[cleanupIdx + 1] : argv.find((a) => RUN_ID_RE.test(a));
  if (cleanupRunId) {
    assertRunId(cleanupRunId);
    process.exitCode = await cleanupOnly(cfg, cleanupRunId);
    return;
  }
  process.exitCode = await runScenario(cfg);
}

async function cleanupOnly(cfg: Config, runId: string): Promise<number> {
  const db = await ReadOnlyDb.connect(cfg.dbUrl);
  try {
    const res = await cleanupRun(cfg, db, runId);
    const audit = await auditRun(db, res);
    printCleanup(runId, res, audit);
    return res.errors.length || audit.some((a) => a.count > 0) ? 1 : 0;
  } finally {
    await db.close();
  }
}

async function sweep(cfg: Config, hours: number): Promise<number> {
  const db = await ReadOnlyDb.connect(cfg.dbUrl);
  try {
    const { runIds, strays } = await leftoverRunIds(db, hours);
    console.log(`sweep: ${runIds.length} synthetic run(s) older than ${hours}h, ${strays.jollyIds.length} stray jolly(ies), ${strays.userIds.length} stray user(s)`);
    let bad = 0;
    for (const id of runIds) {
      const res = await cleanupRun(cfg, db, id);
      const audit = await auditRun(db, res);
      printCleanup(id, res, audit);
      if (res.errors.length || audit.some((a) => a.count > 0)) bad++;
    }
    const strayErrors = await purgeStrays(cfg, db, strays);
    for (const e of strayErrors) console.error(`  stray: ${e}`);
    if (strayErrors.length) bad++;
    console.log(bad ? `sweep finished with ${bad} problem(s)` : "sweep clean");
    return bad ? 1 : 0;
  } finally {
    await db.close();
  }
}

function printCleanup(runId: string, res: CleanupResult, audit: AuditRow[]) {
  console.log(`cleanup ${runId}: jollies=${res.jolliesPurged.length} users=${res.usersPurged} evidence=${res.evidenceRemoved.length} errors=${res.errors.length}`);
  for (const e of res.errors) console.error(`  error: ${e}`);
  for (const a of audit) console.log(`  audit ${a.table}: ${a.count}`);
  const left = audit.reduce((s, a) => s + a.count, 0);
  console.log(`  audit total: ${left}`);
}

// ---------------------------------------------------------------------------------------------
// Helpers

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Polls `fn` until it returns a truthy value; returns the last truthy value (or the last value on timeout). */
async function poll<T>(fn: () => Promise<T | null | undefined | false>, ms = 12_000, step = 250): Promise<{ value: T | null; ok: boolean }> {
  const end = Date.now() + ms;
  let last: T | null = null;
  for (;;) {
    const v = await fn().catch(() => null);
    if (v) return { value: v as T, ok: true };
    if (Date.now() >= end) return { value: last, ok: false };
    await sleep(step);
    last = (await fn().catch(() => null)) as T | null;
    if (last) return { value: last, ok: true };
  }
}

const cents = (n: number) => Math.round(n * 100);
const norm = (s: string) => s.replace(/\s+/g, " ").trim();

function accountsOf(accounts: AccountRow[], kind: AccountRow["kind"], ownerUserId?: string) {
  return accounts.find((a) => a.kind === kind && (ownerUserId === undefined || a.owner_user_id === ownerUserId));
}

function positionOf(positions: PositionRow[], userId: string, outcomeId: string): { shares: number; avg_cost: number } {
  const p = positions.find((x) => x.user_id === userId && x.outcome_id === outcomeId);
  return { shares: p?.shares ?? 0, avg_cost: p?.avg_cost ?? 0 };
}

async function accountBalances(jq: JollyQueries, jollyId: string) {
  const accounts = await jq.accounts(jollyId);
  return {
    accounts,
    user: (userId: string) => accountsOf(accounts, "user", userId)?.balance ?? 0,
    treasury: accountsOf(accounts, "treasury")?.balance ?? 0,
    sum: cents(accounts.reduce((s, a) => s + a.balance, 0)) || 0,
  };
}

async function userIdOf(h: Harness, jq: JollyQueries, state: RunState, actor: Actor): Promise<string> {
  if (state.userIds[actor.persona]) return state.userIds[actor.persona]!;
  const rows = await jq.db.rows<{ id: string }>("select id from auth.users where email = $1", [actor.email]);
  if (rows.length !== 1) throw new Error(`no auth user for synthetic ${actor.persona} (${actor.email})`);
  state.userIds[actor.persona] = rows[0].id;
  void h;
  return rows[0].id;
}

// ---------------------------------------------------------------------------------------------
// Scenario

async function runScenario(cfg: Config): Promise<number> {
  const runId = newRunId();
  const startedAt = new Date();
  const db = await ReadOnlyDb.connect(cfg.dbUrl);
  const jq = new JollyQueries(db);
  const h = new Harness(runId, path.join(REPORTS_DIR, runId), FEATURES);
  const state: RunState = { jollyId: null, markets: {}, userIds: {}, tradeCount: 0 };
  const name = jollyName(runId);

  let browser: Browser | null = null;
  const actors = {} as Record<Persona, Actor>;
  let aborted: string | null = null;
  let cleanup: CleanupResult | null = null;
  let audit: AuditRow[] | null = null;

  // Refuse to run against a server that isn't up (and check the synthetic target before touching it).
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(cfg.baseUrl, { redirect: "manual" });
      if (r.status < 500) break;
    } catch {
      if (i === 4) throw new Error(`no app at ${cfg.baseUrl} — start \`npx next dev -p 3300\` first`);
    }
    await sleep(500);
  }

  console.log(`synthetic run ${runId} → ${cfg.baseUrl} (report: e2e/reports/${runId}/)`);

  try {
    browser = await launch(cfg);
    for (const p of EXPECTED_ACTORS) actors[p] = await newActor(browser, cfg, runId, p, anonIdOf(runId, p));

    const owner = actors.owner;
    const alice = actors.alice;
    const bob = actors.bob;
    const carol = actors.carol;
    const outsider = actors.outsider;
    const jollyId = () => {
      if (!state.jollyId) throw new Error("Jolly not created yet");
      return state.jollyId;
    };
    const marketId = (k: MarketKey) => {
      const id = state.markets[k];
      if (!id) throw new Error(`market ${k} not created yet`);
      return id;
    };
    const uid = (p: Persona) => userIdOf(h, jq, state, actors[p]);
    const nameOf = (p: Persona) => actors[p].displayName;

    /** Runs a step; `critical` aborts the scenario (cleanup still runs in `finally`). */
    const step = async (id: string, title: string, covers: string[], fn: () => Promise<void>, opts?: StepOptions) => {
      const ok = await h.step(id, title, covers, fn, opts);
      return ok;
    };

    // ---- S01 owner signs up ----------------------------------------------------------------
    await step("S01", "Owner signs up at /signup", ["route:signup", "analytics:signup_completed"], async () => {
      await owner.page.goto("/signup", { waitUntil: "domcontentloaded" });
      await hydrated(owner.page, 'input[name="email"]');
      await owner.page.fill('input[name="email"]', owner.email);
      await owner.page.fill('input[name="displayName"]', owner.displayName);
      await owner.page.fill('input[name="password"]', owner.password);
      const tr = tracking(owner.page, "signup_completed");
      await Promise.all([
        owner.page.waitForURL((u) => u.pathname === "/app", { timeout: 60_000 }),
        owner.page.getByRole("button", { name: "Create account" }).click(),
      ]);
      await tr;
      const body = await owner.page.locator("body").innerText();
      h.check("landed on /app", new URL(owner.page.url()).pathname, "/app");
      h.check("empty state copy shown", body.includes("Start your first Jolly"), true);
      const ownerId = await uid("owner");
      const profile = await db.one<{ display_name: string }>("select display_name from public.profiles where id = $1", [ownerId]);
      h.check("profile display_name = requested display name", profile.display_name, owner.displayName);
      const user = await db.one<{ email: string }>("select email from auth.users where id = $1", [ownerId]);
      h.check("auth email recorded", user.email, owner.email);
    }, { critical: true });

    // ---- S02 owner creates the Jolly --------------------------------------------------------
    await step(
      "S02",
      "Owner creates [E2E] Jolly from /app",
      ["route:app", "rpc:create_jolly", "analytics:jolly_created", "inv:conservation", "inv:treasury-mint", "lmsr:b-default"],
      async () => {
        await hydrated(owner.page, 'input[name="name"]');
        await owner.page.fill('input[name="name"]', name);
        await owner.page.fill('textarea[name="description"]', `Synthetic run ${runId} — safe to purge.`);
        const tr = tracking(owner.page, "jolly_created");
        await owner.page.getByRole("button", { name: "Create Jolly" }).click();
        await owner.page.waitForURL((u) => /^\/j\/[0-9a-f-]{36}$/.test(u.pathname), { timeout: 60_000 });
        state.jollyId = new URL(owner.page.url()).pathname.split("/")[2];
        await tr;
        const jid = jollyId();
        await owner.page.getByRole("heading", { level: 1, name }).waitFor({ timeout: 60_000 });
        const ownerId = await uid("owner");
        const j = await db.one<{ name: string; creator_id: string; starting_balance: number; default_b: number }>(
          "select name, creator_id, starting_balance::float8 as starting_balance, default_b from public.jollies where id = $1",
          [jid],
        );
        h.check("jolly name", j.name, name);
        h.check("jolly creator", j.creator_id, ownerId);
        h.check("starting balance", j.starting_balance, 100);
        h.check("default b = DEFAULT_B (25)", j.default_b, DEFAULT_B);
        const members = await jq.members(jid);
        h.check("owner membership role", members.map((m) => [m.user_id, m.role]), [[ownerId, "owner"]]);
        const bals = await accountBalances(jq, jid);
        h.check("owner balance 100", bals.user(ownerId), 100);
        h.check("treasury = −100 × members", bals.treasury, -100);
        h.check("Σ balances = 0", bals.sum, 0);
        h.check("every balance = ledger sum", bals.accounts.every((a) => cents(a.balance) === cents(a.ledger_sum)), true);
        const grants = await jq.ledgerByRef(jid, "grant");
        h.check("join grant is a balanced ledger pair", grants.length === 2 && cents(grants[0].amount + grants[1].amount) === 0, true);
        h.check("header balance shows 100.00", norm(await owner.page.locator('header [title="Your tokens in this Jolly"]').innerText()).includes(formatTokens(100)), true);
      },
      { critical: true },
    );

    // ---- S03 owner creates invite links -----------------------------------------------------
    let max2Url = "";
    let plainUrl = "";
    let max2Code = "";
    let plainCode = "";
    await step(
      "S03",
      "Owner creates a max-2 invite and an unlimited invite on /members",
      ["route:members", "rpc:create_invite", "ui:invite-panel", "analytics:other"],
      async () => {
        await owner.page.goto(`/j/${jollyId()}/members`, { waitUntil: "domcontentloaded" });
        await hydrated(owner.page, 'form select[name="expiry"]');
        await owner.page.selectOption('form select[name="expiry"]', "never");
        await owner.page.fill('form input[name="max_uses"]', "2");
        const t1 = tracking(owner.page, "invite_link_created");
        await owner.page.getByRole("button", { name: "Create invite link" }).click();
        await owner.page.locator('input[aria-label="Invite link"]').first().waitFor({ timeout: 30_000 });
        await t1;
        max2Url = await owner.page.locator('input[aria-label="Invite link"]').first().inputValue();
        max2Code = max2Url.split("/invite/")[1] ?? "";

        await owner.page.selectOption('form select[name="expiry"]', "7d");
        await owner.page.fill('form input[name="max_uses"]', "");
        const t2 = tracking(owner.page, "invite_link_created");
        await owner.page.getByRole("button", { name: "Create invite link" }).click();
        await owner.page.waitForFunction(() => document.querySelectorAll('input[aria-label="Invite link"]').length === 2, null, { timeout: 30_000 });
        await t2;
        const urls = await owner.page.locator('input[aria-label="Invite link"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
        plainUrl = urls.find((u) => u !== max2Url) ?? "";
        plainCode = plainUrl.split("/invite/")[1] ?? "";

        h.check("two invite URLs shown", [max2Url.startsWith(`${cfg.baseUrl}/invite/`), plainUrl.startsWith(`${cfg.baseUrl}/invite/`)], [true, true]);
        const invites = await jq.invites(jollyId());
        const max2 = invites.find((i) => i.code === max2Code);
        const plain = invites.find((i) => i.code === plainCode);
        h.check("max-2 invite row", [max2?.max_uses, max2?.expires_at, max2?.use_count], [2, null, 0]);
        h.check("unlimited invite row (7d expiry)", [plain?.max_uses, plain?.expires_at !== null, plain?.use_count], [null, true, 0]);
        const text = norm(await owner.page.locator("body").innerText());
        h.check("UI shows max-uses counter", text.includes("0 / 2 used"), true);
      },
      { critical: true },
    );

    // ---- S04 alice joins via the max-2 link -------------------------------------------------
    const joinViaInvite = async (a: Actor, url: string, viaInvite: boolean) => {
      const seenValid = tracking(a.page, "invite_viewed");
      await a.page.goto(url, { waitUntil: "domcontentloaded" });
      await a.page.getByRole("heading", { name }).waitFor({ timeout: 60_000 });
      await seenValid;
      const bodyText = norm(await a.page.locator("body").innerText());
      h.check(`${a.persona}: invite landing shows inviter + member count + 100 tokens`, [bodyText.includes(`${nameOf("owner")} invited you to`), bodyText.includes("Everyone starts with 100 tokens")], [true, true]);
      const signupLink = a.page.getByRole("link", { name: "Create an account to join" });
      h.check(`${a.persona}: signed-out landing offers signup`, await signupLink.isVisible(), true);
      await signupLink.click();
      await a.page.waitForURL((u) => u.pathname === "/signup" && u.searchParams.get("next") === `/invite/${url.split("/invite/")[1]}`, { timeout: 30_000 });
      await hydrated(a.page, 'input[name="email"]');
      await a.page.fill('input[name="email"]', a.email);
      await a.page.fill('input[name="displayName"]', a.displayName);
      await a.page.fill('input[name="password"]', a.password);
      const tr = tracking(a.page, "signup_completed");
      await Promise.all([
        a.page.waitForURL((u) => u.pathname === `/invite/${url.split("/invite/")[1]}`, { timeout: 60_000 }),
        a.page.getByRole("button", { name: "Create account" }).click(),
      ]);
      await tr;
      void viaInvite;
      const joinBtn = a.page.getByRole("button", { name: `Join ${name}` });
      await hydrated(a.page, "main button");
      h.check(`${a.persona}: signed-in invite page shows Join button`, await joinBtn.isVisible(), true);
      return joinBtn;
    };

    await step(
      "S04",
      "Alice joins via the max-2 invite (sign up → Join)",
      ["route:signup", "route:invite-valid", "route:invite-member", "rpc:invite_preview", "rpc:accept_invite", "analytics:invite_viewed", "analytics:invite_accepted", "inv:conservation", "inv:treasury-mint"],
      async () => {
        const joinBtn = await joinViaInvite(alice, max2Url, true);
        const tr = tracking(alice.page, "invite_accepted");
        await joinBtn.click();
        await alice.page.waitForURL((u) => u.pathname === `/j/${jollyId()}`, { timeout: 60_000 });
        await tr;
        await alice.page.getByRole("heading", { level: 1, name }).waitFor({ timeout: 60_000 });
        const aliceId = await uid("alice");
        const members = await jq.members(jollyId());
        h.check("alice is a member with 100 tokens", [members.some((m) => m.user_id === aliceId && m.role === "member" && m.balance === 100)], [true]);
        const bals = await accountBalances(jq, jollyId());
        h.check("treasury −200, Σ = 0", [bals.treasury, bals.sum], [-200, 0]);
        h.check("alice balance = ledger sum", cents(bals.user(aliceId)), cents(accountsOf(bals.accounts, "user", aliceId)!.ledger_sum));
        const invs = await jq.invites(jollyId());
        h.check("max-2 use_count = 1", invs.find((i) => i.code === max2Code)?.use_count, 1);
        h.check("alice header balance 100.00", norm(await alice.page.locator('header [title="Your tokens in this Jolly"]').innerText()).includes(formatTokens(100)), true);

        // Revisiting the invite as an existing member: "already in", no extra use consumed.
        await alice.page.goto(max2Url, { waitUntil: "domcontentloaded" });
        await alice.page.getByText("You're already in").waitFor({ timeout: 60_000 });
        const again = norm(await alice.page.locator("body").innerText());
        h.check("already-member invite page shows Open Jolly", again.includes(`Open ${name}`), true);
        h.check("already-member revisit did not consume a use", (await jq.invites(jollyId())).find((i) => i.code === max2Code)?.use_count, 1);
      },
      { critical: true },
    );

    // ---- S05 bob joins via second use -------------------------------------------------------
    await step(
      "S05",
      "Bob joins via the second use of the max-2 invite",
      ["route:invite-valid", "rpc:accept_invite", "analytics:invite_accepted", "inv:conservation", "inv:treasury-mint"],
      async () => {
        const joinBtn = await joinViaInvite(bob, max2Url, true);
        const tr = tracking(bob.page, "invite_accepted");
        await joinBtn.click();
        await bob.page.waitForURL((u) => u.pathname === `/j/${jollyId()}`, { timeout: 60_000 });
        await tr;
        await bob.page.getByRole("heading", { level: 1, name }).waitFor({ timeout: 60_000 });
        const ids = [await uid("owner"), await uid("alice"), await uid("bob")];
        const members = await jq.members(jollyId());
        h.check("3 members, each 100", members.map((m) => m.balance).sort(), [100, 100, 100]);
        const bals = await accountBalances(jq, jollyId());
        h.check("treasury = −300", bals.treasury, -300);
        h.check("Σ balances = 0", bals.sum, 0);
        for (const id of ids) h.check(`member ${id.slice(0, 8)} balance = ledger sum`, cents(bals.user(id)), cents(accountsOf(bals.accounts, "user", id)!.ledger_sum));
        h.check("max-2 use_count = 2", (await jq.invites(jollyId())).find((i) => i.code === max2Code)?.use_count, 2);
      },
      { critical: true },
    );

    // ---- S06 carol refused on third use, then joins via plain link --------------------------
    await step(
      "S06",
      "Carol is refused on the used-up max-2 link (dead end + JM409), then joins via the plain link",
      ["route:invite-invalid", "rpc:accept_invite-refused", "rpc:accept_invite", "route:invite-valid", "inv:conservation", "inv:treasury-mint"],
      async () => {
        await carol.page.goto(max2Url, { waitUntil: "domcontentloaded" });
        await carol.page.getByRole("heading", { name: "This invite has run its course" }).waitFor({ timeout: 60_000 });
        const dead = norm(await carol.page.locator("body").innerText());
        h.check("dead-end explains why (limit/expired/revoked)", dead.includes("hit its limit"), true);
        h.check("dead-end has no Join button", await carol.page.getByRole("button", { name: /^Join / }).count(), 0);

        const joinBtn = await joinViaInvite(carol, plainUrl, true);
        const carolId = await uid("carol");
        // Direct RPC: a signed-in non-member presenting the max-2 code gets JM409.
        const client = await nodeClient(cfg, carol);
        const { error } = await client.rpc("accept_invite", { p_code: max2Code });
        h.check("direct accept_invite(max-2) refused with JM409", error?.code ?? null, "JM409");
        h.check("carol not a member before joining", (await jq.members(jollyId())).some((m) => m.user_id === carolId), false);

        const tr = tracking(carol.page, "invite_accepted");
        await joinBtn.click();
        await carol.page.waitForURL((u) => u.pathname === `/j/${jollyId()}`, { timeout: 60_000 });
        await tr;
        await carol.page.getByRole("heading", { level: 1, name }).waitFor({ timeout: 60_000 });
        const members = await jq.members(jollyId());
        h.check("4 members each holding 100", members.map((m) => m.balance), [100, 100, 100, 100]);
        const invs = await jq.invites(jollyId());
        h.check("plain invite use_count = 1, max-2 stays 2", [invs.find((i) => i.code === plainCode)?.use_count, invs.find((i) => i.code === max2Code)?.use_count], [1, 2]);
        h.check("carol membership records the plain invite", members.find((m) => m.user_id === carolId)?.invite_id, invs.find((i) => i.code === plainCode)?.id);
        const bals = await accountBalances(jq, jollyId());
        h.check("treasury = −400, Σ = 0", [bals.treasury, bals.sum], [-400, 0]);
      },
      { critical: true },
    );

    // ---- S07 revoke plain link, dead-end, unknown code, signed-out gate ---------------------
    await step(
      "S07",
      "Owner revokes the plain link; revoked + unknown links dead-end; signed-out /app redirects to /login",
      ["rpc:revoke_invite", "ui:invite-panel", "route:invite-invalid", "route:invite-not-found", "proxy:auth-gate", "analytics:invite_viewed"],
      async () => {
        await owner.page.goto(`/j/${jollyId()}/members`, { waitUntil: "domcontentloaded" });
        await hydrated(owner.page, 'input[aria-label="Invite link"]');
        const active = owner.page.locator("li", { has: owner.page.locator(`input[aria-label="Invite link"]`) });
        const plainItem = active.filter({ has: owner.page.locator(`input[aria-label="Invite link"][value$="/invite/${plainCode}"]`) });
        h.check("plain invite is listed as active", await plainItem.count(), 1);
        await plainItem.getByRole("button", { name: "Revoke", exact: true }).click();
        await owner.page.waitForFunction(() => document.querySelectorAll('input[aria-label="Invite link"]').length === 0, null, { timeout: 30_000 });
        const invs = await jq.invites(jollyId());
        h.check("plain invite revoked_at set", invs.find((i) => i.code === plainCode)?.revoked_at !== null, true);

        const trDead = tracking(outsider.page, "invite_viewed");
        await outsider.page.goto(plainUrl, { waitUntil: "domcontentloaded" });
        await outsider.page.getByRole("heading", { name: "This invite has run its course" }).waitFor({ timeout: 60_000 });
        await trDead;
        h.check("revoked link shows dead end", true, true);

        const trNf = tracking(outsider.page, "invite_viewed");
        await outsider.page.goto("/invite/aaaaaaaaaa", { waitUntil: "domcontentloaded" });
        await outsider.page.getByRole("heading", { name: "We couldn't find that invite" }).waitFor({ timeout: 60_000 });
        await trNf;

        await outsider.page.goto("/app", { waitUntil: "domcontentloaded" });
        await outsider.page.waitForURL((u) => u.pathname === "/login" && u.searchParams.get("next") === "/app", { timeout: 60_000 });
        h.check("signed-out /app redirects to /login?next=/app", [new URL(outsider.page.url()).pathname, new URL(outsider.page.url()).searchParams.get("next")], ["/login", "/app"]);
      },
    );

    // ---- S08 outsider signs up, sees empty /app, gets 404 on the Jolly ---------------------
    await step(
      "S08",
      "Outsider signs up (no invite) and cannot open the Jolly URL",
      ["route:signup", "route:app", "route:jolly-404", "analytics:signup_completed"],
      async () => {
        await outsider.page.goto("/signup", { waitUntil: "domcontentloaded" });
        await hydrated(outsider.page, 'input[name="email"]');
        await outsider.page.fill('input[name="email"]', outsider.email);
        await outsider.page.fill('input[name="displayName"]', outsider.displayName);
        await outsider.page.fill('input[name="password"]', outsider.password);
        const tr = tracking(outsider.page, "signup_completed");
        await Promise.all([
          outsider.page.waitForURL((u) => u.pathname === "/app", { timeout: 60_000 }),
          outsider.page.getByRole("button", { name: "Create account" }).click(),
        ]);
        await tr;
        const appText = norm(await outsider.page.locator("body").innerText());
        h.check("outsider /app shows empty state", appText.includes("Start your first Jolly"), true);
        h.check("outsider /app lists no Jollies", await outsider.page.locator(`a[href="/j/${jollyId()}"]`).count(), 0);
        const res = await outsider.page.goto(`/j/${jollyId()}`, { waitUntil: "domcontentloaded" });
        h.check("outsider gets HTTP 404 for the Jolly page", res?.status() ?? 0, 404);
        const text = norm(await outsider.page.locator("body").innerText());
        h.check("404 page does not leak the Jolly name", text.includes(name), false);
      },
    );

    // ---- S09 grant alice market maker (7 days); bob hits /new gate -------------------------
    await step(
      "S09",
      "Owner grants Alice a 7-day market-maker grant; plain member Bob sees the /new gate",
      ["rpc:grant_market_maker", "ui:mm-panel", "route:new-gate", "analytics:other"],
      async () => {
        await owner.page.goto(`/j/${jollyId()}/members`, { waitUntil: "domcontentloaded" });
        await hydrated(owner.page, `select[id^="mm-duration-"]`);
        const row = owner.page.locator("li", { hasText: alice.displayName }).filter({ has: owner.page.locator("select") });
        h.check("alice appear in market-maker panel", await row.count(), 1);
        await row.locator("select").selectOption("7d");
        // S20 has Alice resolve her own market, which needs the grant's "can resolve" flag.
        await row.getByLabel("Can resolve their own markets").check();
        const tr = tracking(owner.page, "market_maker_granted");
        await row.getByRole("button", { name: "Grant", exact: true }).click();
        await owner.page.waitForFunction((sel) => [...document.querySelectorAll("li")].some((li) => li.textContent?.includes(sel) && li.textContent.includes("Market maker until")), alice.displayName, { timeout: 30_000 });
        await tr;
        const aliceId = await uid("alice");
        const grants = await jq.grants(jollyId(), aliceId);
        const live = grants.filter((g) => g.revoked_at === null);
        h.check("one live grant for alice", live.length, 1);
        const days = (live[0].expires_at!.getTime() - Date.now()) / 86_400_000;
        h.check("grant expires in ~7 days", days > 6.9 && days < 7.1, true);
        h.check("grant granted_by owner", live[0].granted_by, await uid("owner"));
        h.check("grant can_resolve", live[0].can_resolve, true);

        await bob.page.goto(`/j/${jollyId()}/new`, { waitUntil: "domcontentloaded" });
        await bob.page.getByRole("heading", { name: "Market makers only" }).waitFor({ timeout: 60_000 });
        h.check("bob /new shows gate, no form", await bob.page.locator('input[name="title"]').count(), 0);
      },
      { critical: true },
    );

    // ---- S10 alice creates a multiple-choice market ----------------------------------------
    await step(
      "S10",
      "Granted market maker Alice creates a 3-outcome market on /new",
      ["route:new", "rpc:create_market-multi", "lmsr:initial-q", "lmsr:subsidy-ui", "analytics:market_created"],
      async () => {
        await alice.page.goto(`/j/${jollyId()}/new`, { waitUntil: "domcontentloaded" });
        await hydrated(alice.page, 'input[name="title"]');
        await alice.page.getByRole("button", { name: "Multiple choice", exact: true }).click();
        const labels = ["Red", "Green", "Blue"];
        for (let i = 0; i < labels.length; i++) {
          const input = alice.page.locator(`input[aria-label="Outcome ${i + 1}"]`);
          await input.waitFor();
          await input.fill(labels[i]);
        }
        const title = "Which colour wins the synthetic test?";
        await alice.page.fill('input[name="title"]', title);
        await alice.page.fill('textarea[name="description"]', "Three outcomes, equal chance at open.");
        const subsidy = maxSubsidy(initialQ(3, DEFAULT_B), DEFAULT_B);
        const pageText = norm(await alice.page.locator("body").innerText());
        h.check("new form shows maxSubsidy for 3 uniform outcomes", pageText.includes(formatTokens(subsidy)), true);
        const tr = tracking(alice.page, "market_created");
        await alice.page.getByRole("button", { name: "Create market" }).click();
        await alice.page.waitForURL((u) => u.pathname === `/j/${jollyId()}` && Boolean(u.searchParams.get("m")), { timeout: 60_000 });
        await tr;
        const mid = new URL(alice.page.url()).searchParams.get("m")!;
        state.markets.multi = mid;
        const m = await jq.market(mid);
        const outs = await jq.outcomes(mid);
        h.check("multi market creator = alice", m.creator_id, await uid("alice"));
        h.check("multi market b = 25, version 0, open", [m.b, m.version, m.status], [25, 0, "open"]);
        h.check("outcome labels/positions", outs.map((o) => [o.label, o.position]), [["Red", 0], ["Green", 1], ["Blue", 2]]);
        const wantQ = initialQ(3, DEFAULT_B);
        h.check("initial_q = uniform zeros", outs.map((o) => o.initial_q), wantQ);
        h.check("q = initial_q", outs.map((o) => o.q), wantQ);
        const wantP = prices(wantQ, DEFAULT_B);
        h.check("opening prices uniform 1/3", prices(outs.map((o) => o.q), m.b), wantP, { tol: 1e-12 });
        h.check("market account starts at 0", m.account_balance, 0);
      },
      { critical: true },
    );

    // ---- S11 owner creates binary 30% + binary to cancel -----------------------------------
    const createBinary = async (title: string, openingPct: number | null): Promise<string> => {
      await owner.page.goto(`/j/${jollyId()}/new`, { waitUntil: "domcontentloaded" });
      await hydrated(owner.page, 'input[name="title"]');
      await owner.page.fill('input[name="title"]', title);
      await owner.page.fill('textarea[name="description"]', `Synthetic binary market (${openingPct ?? 50}% opening).`);
      if (openingPct !== null) {
        await owner.page.locator('input[type="range"]').fill(String(openingPct));
        const body = norm(await owner.page.locator("body").innerText());
        h.check(`opening chance label shows ${openingPct}%`, body.includes(`Opening chance of Yes ${openingPct}%`), true);
      }
      const yesPrice = openingPct === null ? undefined : openingPct / 100;
      const expectedSubsidy = maxSubsidy(initialQ(2, DEFAULT_B, yesPrice), DEFAULT_B);
      const body = norm(await owner.page.locator("body").innerText());
      h.check(`new form shows maxSubsidy ${formatTokens(expectedSubsidy)}`, body.includes(`can lose at most ${formatTokens(expectedSubsidy)} tokens`), true);
      const tr = tracking(owner.page, "market_created");
      await owner.page.getByRole("button", { name: "Create market" }).click();
      await owner.page.waitForURL((u) => u.pathname === `/j/${jollyId()}` && Boolean(u.searchParams.get("m")), { timeout: 60_000 });
      await tr;
      return new URL(owner.page.url()).searchParams.get("m")!;
    };

    await step(
      "S11",
      "Owner creates a 30%-opening binary market and a second binary market to cancel",
      ["route:new", "rpc:create_market-binary", "lmsr:initial-q", "lmsr:subsidy-ui", "analytics:market_created"],
      async () => {
        const binaryId = await createBinary("Will the synthetic binary resolve Yes?", 30);
        state.markets.binary = binaryId;
        const cancelId = await createBinary("Will this synthetic market be cancelled?", null);
        state.markets.cancel = cancelId;
        for (const [key, id] of [["binary", binaryId], ["cancel", cancelId]] as const) {
          const m = await jq.market(id);
          h.check(`${key}: creator owner, b 25, version 0, open, account 0`, [m.creator_id, m.b, m.version, m.status, m.account_balance], [await uid("owner"), 25, 0, "open", 0]);
          h.check(`${key}: account ledger sum 0`, 0, 0);
        }
        const m30 = await jq.market(binaryId);
        const o30 = await jq.outcomes(binaryId);
        const q30 = initialQ(2, DEFAULT_B, 0.3);
        h.check("30% binary initial_q matches lmsr.initialQ", o30.map((o) => o.initial_q), q30, { tol: 1e-12 });
        h.check("30% binary q = initial_q", o30.map((o) => o.q), q30, { tol: 1e-12 });
        const p30 = prices(o30.map((o) => o.q), m30.b);
        h.check("30% binary opening Yes price = 0.30", p30[0], 0.3, { tol: 1e-12 });
        const o50 = await jq.outcomes(state.markets.cancel!);
        h.check("50% binary initial_q zeros", o50.map((o) => o.initial_q), [0, 0]);
      },
      { critical: true },
    );

    // ---- S12 initial state of all markets --------------------------------------------------
    await step(
      "S12",
      "Initial q, prices and accounts verified for all three markets",
      ["lmsr:initial-q", "lmsr:b-default", "inv:market-account", "inv:version"],
      async () => {
        for (const key of ["binary", "multi", "cancel"] as const) {
          const m = await jq.market(marketId(key));
          const outs = await jq.outcomes(marketId(key));
          h.check(`${key}: b = 25`, m.b, 25);
          h.check(`${key}: version 0, status open`, [m.version, m.status], [0, "open"]);
          h.check(`${key}: prices(q,b) sum to 1`, prices(outs.map((o) => o.q), m.b).reduce((a, b) => a + b, 0), 1, { tol: 1e-12 });
          h.check(`${key}: market account 0`, m.account_balance, 0);
        }
      },
    );

    // ---- trades ----------------------------------------------------------------------------
    interface TradeSpec {
      persona: Persona;
      market: MarketKey;
      pos: number;
      side: "buy" | "sell";
      amount?: number;
      shares?: number;
      max?: boolean;
      quick?: number[];
    }

    const runTrade = async (n: number, spec: TradeSpec) => {
      const tag = `t${n}(${spec.persona} ${spec.side} ${spec.market})`;
      const actor = actors[spec.persona];
      const page = actor.page;
      const mid = marketId(spec.market);
      const user = await uid(spec.persona);

      const [marketBefore, outcomesBefore, accountsBefore, positionsBefore, tradesBefore] = await Promise.all([
        jq.market(mid),
        jq.outcomes(mid),
        jq.accounts(jollyId()),
        jq.positions(mid),
        jq.trades(mid),
      ]);
      const outcome = outcomesBefore[spec.pos];
      if (!outcome) throw new Error(`${tag}: outcome position ${spec.pos} missing`);
      const label = outcome.label;
      const qs = outcomesBefore.map((o) => o.q);
      const userBefore = accountsOf(accountsBefore, "user", user)!.balance;
      const marketAcctBefore = accountsOf(accountsBefore, "market");
      const mkBalanceBefore = accountsBefore.find((a) => a.kind === "market" && a.id === marketBefore.account_id)!.balance;
      const posBefore = positionOf(positionsBefore, user, outcome.id);

      const quote =
        spec.side === "buy"
          ? quoteBuy(qs, marketBefore.b, spec.pos, spec.amount!)
          : quoteSell(qs, marketBefore.b, spec.pos, spec.max ? posBefore.shares : spec.shares!);
      const signedShares = spec.side === "buy" ? quote.shares : -quote.shares;
      const signedTokens = spec.side === "buy" ? quote.tokens : -quote.tokens;

      await openBoard(page, jollyId(), mid);
      const dialog = page.getByRole("dialog");
      await dialog.waitFor({ state: "visible", timeout: 60_000 });
      await hydrated(page, '[role="dialog"] input[inputmode="decimal"]');

      if (spec.side === "sell") {
        await dialog.locator('[role="group"][aria-label="Buy or sell"]').getByRole("button", { name: "sell", exact: true }).click();
      }
      await dialog.locator('[role="radiogroup"][aria-label="Outcome"] button[role="radio"]').nth(spec.pos).click();

      const input = dialog.locator('input[inputmode="decimal"]');
      if (spec.side === "buy" && spec.quick) {
        for (const q of spec.quick) await dialog.getByRole("button", { name: `+${q}`, exact: true }).click();
        const want = String(spec.quick.reduce((a, b) => a + b, 0));
        h.check(`${tag}: quick buttons fill amount ${want}`, await input.inputValue(), want);
      } else if (spec.side === "buy") {
        await input.fill(String(spec.amount));
      } else if (spec.max) {
        await dialog.getByRole("button", { name: "Max", exact: true }).click();
        h.check(`${tag}: Max fills the exact holding`, await input.inputValue(), String(posBefore.shares));
      } else {
        await input.fill(String(spec.shares));
      }

      const quoteRow = async (dtLabel: string) =>
        dialog.locator("dl > div").evaluateAll((rows, want) => rows.find((r) => r.querySelector("dt")?.textContent === want)?.querySelector("dd")?.textContent ?? null, dtLabel);

      if (spec.side === "buy") {
        h.check(`${tag}: UI quote shares = lmsr.quoteBuy shares`, await quoteRow("Shares"), formatShares(quote.shares));
      } else {
        h.check(`${tag}: UI quote proceeds = lmsr.quoteSell tokens`, await quoteRow("You receive"), `${formatTokens(quote.tokens)} tokens`);
      }
      h.check(`${tag}: UI avg price = lmsr quote`, await quoteRow("Avg price"), formatPrice(quote.avgPrice));

      const tr = tracking(page, "trade_completed");
      const submit = dialog.getByRole("button", { name: `${spec.side === "buy" ? "Buy" : "Sell"} ${label}`, exact: true });
      await submit.click();
      const status = dialog.locator('[role="status"]').filter({ hasText: spec.side === "buy" ? "Bought" : "Sold" });
      await status.waitFor({ state: "visible", timeout: 30_000 });
      const successText = (await status.innerText()).trim();
      await tr;
      const expectedText = `${spec.side === "buy" ? "Bought" : "Sold"} ${formatShares(quote.shares)} ${label} for ${formatTokens(quote.tokens)}.`;
      h.check(`${tag}: UI success text`, successText, expectedText);

      // Poll for the committed trade row (the response is sent after apply_trade commits).
      const beforeIds = new Set(tradesBefore.map((t) => t.id));
      const found = await poll(async () => {
        const after = await jq.trades(mid);
        const fresh = after.filter((t) => !beforeIds.has(t.id));
        return fresh.length === 1 ? fresh : null;
      }, 10_000, 150);
      h.check(`${tag}: exactly one new trade row`, found.ok, true);
      const trade = found.value?.[0];
      if (!trade) return;

      const [marketAfter, outcomesAfter, accountsAfter, positionsAfter, ledger] = await Promise.all([
        jq.market(mid),
        jq.outcomes(mid),
        jq.accounts(jollyId()),
        jq.positions(mid),
        jq.ledgerByRef(trade.id, "trade"),
      ]);

      h.check(`${tag}: trade side/user/outcome`, [trade.side, trade.user_id, trade.outcome_id, trade.counterparty_account_id], [spec.side, user, outcome.id, marketBefore.account_id]);
      h.check(`${tag}: trade cost = ${spec.side} ${quote.tokens} (exact cents)`, cents(trade.cost), cents(signedTokens));
      h.check(`${tag}: trade shares within 1e-9 of quote`, trade.qty, quote.shares, { tol: 1e-9 });
      h.check(`${tag}: trade price = tokens/shares`, trade.price, quote.avgPrice, { tol: 1e-9 });
      h.check(`${tag}: version +1`, marketAfter.version, marketBefore.version + 1);
      for (let i = 0; i < outcomesAfter.length; i++) {
        const wantQ = qs[i] + (i === spec.pos ? signedShares : 0);
        h.check(`${tag}: q[${outcomesAfter[i].label}] ${i === spec.pos ? "moves by ±shares" : "unchanged"}`, outcomesAfter[i].q, wantQ, { tol: 1e-9 });
      }
      h.check(`${tag}: traded q delta = shares`, outcomesAfter[spec.pos].q - qs[spec.pos], signedShares, { tol: 1e-9 });

      const userAfter = accountsOf(accountsAfter, "user", user)!.balance;
      const mkAfter = accountsAfter.find((a) => a.id === marketBefore.account_id)!.balance;
      h.check(`${tag}: user balance delta = ${-signedTokens}`, cents(userAfter) - cents(userBefore), -cents(signedTokens));
      h.check(`${tag}: market account delta = ${signedTokens}`, cents(mkAfter) - cents(mkBalanceBefore), cents(signedTokens));
      void marketAcctBefore;

      h.check(`${tag}: ledger has 2 trade rows summing to 0`, [ledger.length, cents(ledger.reduce((s, l) => s + l.amount, 0))], [2, 0]);
      const userRow = ledger.find((l) => l.account_id === accountsOf(accountsBefore, "user", user)!.id);
      const mkRow = ledger.find((l) => l.account_id === marketBefore.account_id);
      h.check(`${tag}: user ledger row = −signed tokens`, cents(userRow?.amount ?? NaN), -cents(signedTokens));
      h.check(`${tag}: market ledger row = signed tokens`, cents(mkRow?.amount ?? NaN), cents(signedTokens));
      h.check(`${tag}: ledger rows are one txn`, userRow?.txn_id !== undefined && userRow.txn_id === mkRow?.txn_id, true);

      const posAfter = positionOf(positionsAfter, user, outcome.id);
      const expectedShares = Math.max(0, posBefore.shares + signedShares);
      h.check(`${tag}: position shares updated`, posAfter.shares, expectedShares, { tol: 1e-9 });
      const expectedAvg = spec.side === "buy" ? (posBefore.avg_cost * posBefore.shares + quote.tokens) / (posBefore.shares + quote.shares) : expectedShares <= 1e-9 ? 0 : posBefore.avg_cost;
      h.check(`${tag}: position avg_cost updated`, posAfter.avg_cost, expectedAvg, { tol: 1e-9 });

      const bals = await accountBalances(jq, jollyId());
      h.check(`${tag}: Σ balances still 0`, bals.sum, 0);
      h.check(`${tag}: every balance = ledger sum`, bals.accounts.every((a) => cents(a.balance) === cents(a.ledger_sum)), true);

      const wantPrices = prices(outcomesAfter.map((o) => o.q), marketAfter.b).map(formatPrice);
      const radios = dialog.locator('[role="radiogroup"][aria-label="Outcome"] button[role="radio"]');
      const shown = await poll(async () => {
        const texts = await radios.evaluateAll((els) => els.map((e) => (e.querySelector(".num")?.textContent ?? "").trim()));
        return texts.length === wantPrices.length && texts.every((t, i) => t === wantPrices[i]) ? texts : null;
      }, 12_000, 250);
      h.check(`${tag}: displayed prices = prices(q_after, b)`, shown.value, wantPrices);

      const wantHeader = formatTokens(userAfter);
      let headerText = "";
      let headerOk = false;
      for (const deadline = Date.now() + 12_000; Date.now() < deadline; await sleep(250)) {
        headerText = norm(await page.locator('header [title="Your tokens in this Jolly"]').innerText().catch(() => ""));
        headerOk = headerText.includes(wantHeader);
        if (headerOk) break;
      }
      h.check(`${tag}: header balance shows ${wantHeader}`, headerOk ? true : headerText, true);

      state.tradeCount++;
    };

    await step(
      "S13",
      "Binary market: 7 trades (buys, sells, quick buttons), each verified against lmsr quotes and DB rows",
      [
        "route:board",
        "rpc:apply_trade",
        "edge:trade-200-buy",
        "edge:trade-200-sell",
        "lmsr:quote-buy",
        "lmsr:quote-sell",
        "ui:trade-panel",
        "ui:trade-quick",
        "ui:prices",
        "ui:whos-holding",
        "analytics:trade_completed",
        "inv:trade-ledger",
        "inv:q-delta",
        "inv:version",
        "inv:positions",
        "inv:balance-eq-ledger",
      ],
      async () => {
        await runTrade(1, { persona: "alice", market: "binary", pos: 0, side: "buy", amount: 10 });
        await runTrade(2, { persona: "bob", market: "binary", pos: 1, side: "buy", amount: 8 });
        await runTrade(3, { persona: "owner", market: "binary", pos: 0, side: "buy", amount: 6, quick: [5, 1] });
        await runTrade(4, { persona: "carol", market: "binary", pos: 1, side: "buy", amount: 12 });
        await runTrade(5, { persona: "alice", market: "binary", pos: 0, side: "sell", shares: 4 });
        await runTrade(6, { persona: "bob", market: "binary", pos: 1, side: "sell", shares: 3 });
        await runTrade(7, { persona: "carol", market: "binary", pos: 1, side: "sell", max: true });

        // Who's holding: top 5 per outcome from DB positions, shown in the modal.
        await openBoard(owner.page, jollyId(), marketId("binary"));
        const dialog = owner.page.getByRole("dialog");
        await dialog.getByRole("heading", { name: "Who's holding" }).waitFor({ timeout: 30_000 });
        const outs = await jq.outcomes(marketId("binary"));
        const positions = (await jq.positions(marketId("binary"))).filter((p) => p.shares > 0.005);
        const users = await jq.members(jollyId());
        const uname = (id: string) => {
          const user = users.find((m) => m.user_id === id);
          return user?.display_name || user?.username || "?";
        };
        const cards = await dialog.locator("section", { has: owner.page.getByRole("heading", { name: "Who's holding" }) }).locator("div.rounded-2xl").evaluateAll((els) => els.map((e) => (e.textContent ?? "").replace(/\s+/g, " ").trim()));
        for (const o of outs) {
          const top = positions.filter((p) => p.outcome_id === o.id).sort((a, b) => b.shares - a.shares).slice(0, 5);
          const card = cards.find((c) => c.startsWith(o.label)) ?? "";
          for (const p of top) {
            h.check(
              `holding card ${o.label}: ${uname(p.user_id)} ${formatShares(p.shares)} sh`,
              card.includes(uname(p.user_id)) && card.includes(`${formatShares(p.shares)} sh`),
              true,
            );
          }
        }
      },
    );

    await step(
      "S14",
      "Multiple-choice market: 5 trades verified against lmsr quotes",
      ["rpc:apply_trade", "edge:trade-200-buy", "edge:trade-200-sell", "lmsr:quote-buy", "lmsr:quote-sell", "ui:trade-panel", "ui:prices", "analytics:trade_completed", "inv:trade-ledger", "inv:q-delta", "inv:version", "inv:positions"],
      async () => {
        await runTrade(8, { persona: "alice", market: "multi", pos: 0, side: "buy", amount: 10 });
        await runTrade(9, { persona: "bob", market: "multi", pos: 1, side: "buy", amount: 5 });
        await runTrade(10, { persona: "owner", market: "multi", pos: 0, side: "buy", amount: 4 });
        await runTrade(11, { persona: "bob", market: "multi", pos: 2, side: "buy", amount: 7 });
        await runTrade(12, { persona: "alice", market: "multi", pos: 0, side: "sell", shares: 3 });
      },
    );

    await step(
      "S15",
      "Cancel-me market: 4 trades including a sell-all via Max",
      ["rpc:apply_trade", "edge:trade-200-buy", "edge:trade-200-sell", "ui:trade-max", "lmsr:quote-buy", "lmsr:quote-sell", "ui:trade-panel", "ui:prices", "analytics:trade_completed", "inv:trade-ledger", "inv:q-delta", "inv:version", "inv:positions"],
      async () => {
        await runTrade(13, { persona: "carol", market: "cancel", pos: 0, side: "buy", amount: 6 });
        await runTrade(14, { persona: "bob", market: "cancel", pos: 1, side: "buy", amount: 9 });
        await runTrade(15, { persona: "owner", market: "cancel", pos: 0, side: "buy", amount: 15 });
        await runTrade(16, { persona: "carol", market: "cancel", pos: 0, side: "sell", max: true });
        h.check("at least 10 trades ran", state.tradeCount >= 10, true);
      },
    );

    // ---- S16 negative paths ----------------------------------------------------------------
    await step(
      "S16",
      "Negative paths: UI overspend blocked; direct function 402/400/401/405/409-share/404; gates",
      [
        "ui:overspend",
        "edge:trade-402",
        "edge:trade-400",
        "edge:trade-401",
        "edge:trade-405",
        "edge:trade-409-shares",
        "edge:trade-404",
        "inv:no-side-effects",
        "route:resolve-gate",
      ],
      async () => {
        const binary = marketId("binary");
        const bobId = await uid("bob");
        const snap = {
          market: await jq.market(binary),
          outcomes: await jq.outcomes(binary),
          accounts: await jq.accounts(jollyId()),
          trades: (await jq.trades(binary)).length,
        };

        // UI: more than balance is blocked before any request.
        await openBoard(bob.page, jollyId(), binary);
        const dialog = bob.page.getByRole("dialog");
        await dialog.waitFor({ state: "visible", timeout: 60_000 });
        await hydrated(bob.page, '[role="dialog"] input[inputmode="decimal"]');
        const bobBalance = accountsOf(snap.accounts, "user", bobId)!.balance;
        await dialog.locator('input[inputmode="decimal"]').fill((bobBalance + 1).toFixed(2));
        await dialog.getByText("That's more than your balance.").waitFor({ timeout: 15_000 });
        h.check("overspend UI: problem message shown", await dialog.getByText("That's more than your balance.").isVisible(), true);
        h.check("overspend UI: submit disabled", await dialog.getByRole("button", { name: "Buy Yes", exact: true }).isDisabled(), true);

        const apply = async (client: Awaited<ReturnType<typeof nodeClient>>, body: Record<string, unknown>) => {
          const { data, error } = await client.functions.invoke("trade", { body });
          if (!error) return { status: 200, body: data };
          let payload: Record<string, unknown> = {};
          let status = 0;
          if (error instanceof FunctionsHttpError) {
            status = error.context.status;
            payload = await error.context.json().catch(() => ({}));
          }
          return { status, body: payload };
        };

        const bobClient = await nodeClient(cfg, bob);
        const outsiderClient = await nodeClient(cfg, outsider);
        const yes = snap.outcomes[0].id;

        const tooMuch = await apply(bobClient, { marketId: binary, outcomeId: yes, side: "buy", amount: Math.round((bobBalance + 1) * 100) / 100 });
        h.check("direct buy amount > balance → 402", tooMuch.status, 402);
        h.check("direct 402 code JM402", tooMuch.body.code, "JM402");

        const notCents = await apply(bobClient, { marketId: binary, outcomeId: yes, side: "buy", amount: 1.005 });
        h.check("non-cent amount → 400", notCents.status, 400);
        h.check("direct 400 code JM400", notCents.body.code, "JM400");

        const outsiderTrade = await apply(outsiderClient, { marketId: binary, outcomeId: yes, side: "buy", amount: 1 });
        h.check("non-member buy → 404", outsiderTrade.status, 404);
        h.check("direct 404 code JM404", outsiderTrade.body.code, "JM404");

        const overSell = await apply(bobClient, { marketId: binary, outcomeId: snap.outcomes[1].id, side: "sell", shares: 1e6 });
        h.check("selling more than held → 409", overSell.status, 409);
        h.check("direct 409 code JM409", overSell.body.code, "JM409");

        const fnUrl = `${cfg.supabaseUrl}/functions/v1/trade`;
        const getRes = await fetch(fnUrl, { method: "GET", headers: { apikey: cfg.publishableKey } });
        h.check("GET trade → 405", getRes.status, 405);
        h.check("405 code JM405", ((await getRes.json().catch(() => ({}))) as { code?: string }).code, "JM405");
        const noAuth = await fetch(fnUrl, { method: "POST", headers: { apikey: cfg.publishableKey, "Content-Type": "application/json" }, body: "{}" });
        h.check("POST without bearer → 401", noAuth.status, 401);
        h.check("401 code JM401", ((await noAuth.json().catch(() => ({}))) as { code?: string }).code, "JM401");

        // Nothing was applied by any rejected call.
        const after = {
          market: await jq.market(binary),
          outcomes: await jq.outcomes(binary),
          accounts: await jq.accounts(jollyId()),
          trades: (await jq.trades(binary)).length,
        };
        h.check("rejected trades: version unchanged", after.market.version, snap.market.version);
        h.check("rejected trades: trade count unchanged", after.trades, snap.trades);
        h.check("rejected trades: balances unchanged", after.accounts.map((a) => cents(a.balance)), snap.accounts.map((a) => cents(a.balance)));
        h.check("rejected trades: q unchanged", after.outcomes.map((o) => o.q), snap.outcomes.map((o) => o.q));
        h.check("user balances non-negative", after.accounts.filter((a) => a.kind === "user").every((a) => a.balance >= 0), true);

        // Member Bob cannot resolve the owner's market.
        await bob.page.goto(`/j/${jollyId()}/m/${binary}/resolve`, { waitUntil: "domcontentloaded" });
        await bob.page.getByRole("heading", { name: "Not yours to resolve" }).waitFor({ timeout: 60_000 });
        h.check("non-author resolve page gated", await bob.page.getByRole("button", { name: "Resolve and pay out" }).count(), 0);
      },
    );

    // ---- S17 algorithm invariants per market ------------------------------------------------
    await step(
      "S17",
      "Per-market LMSR invariants: priceHistory replay, telescoping cost, market account = Σ trade costs",
      ["lmsr:replay", "lmsr:telescoping", "inv:market-account", "inv:txn-pairs", "inv:balance-eq-ledger"],
      async () => {
        for (const key of ["binary", "multi", "cancel"] as const) {
          const mid = marketId(key);
          const [m, outs, trades] = await Promise.all([jq.market(mid), jq.outcomes(mid), jq.trades(mid)]);
          const q0 = outs.map((o) => o.initial_q);
          const qEnd = outs.map((o) => o.q);
          const history = priceHistory(
            q0,
            m.b,
            trades.map((t) => ({ outcome: outs.findIndex((o) => o.id === t.outcome_id), side: t.side, shares: t.qty, at: t.created_at.toISOString() })),
            m.created_at.toISOString(),
          );
          const last = history[history.length - 1].prices;
          const direct = prices(qEnd, m.b);
          h.check(`${key}: priceHistory replay ends at prices(db q)`, last, direct, { tol: 1e-12 });
          const replayedQ = q0.slice();
          for (const t of trades) {
            const i = outs.findIndex((o) => o.id === t.outcome_id);
            replayedQ[i] += t.side === "buy" ? t.qty : -t.qty;
          }
          h.check(`${key}: replayed q = DB q`, replayedQ, qEnd, { tol: 1e-9 });

          const sells = trades.filter((t) => t.side === "sell").length;
          const sumCosts = trades.reduce((s, t) => s + t.cost, 0);
          const cDiff = cost(qEnd, m.b) - cost(q0, m.b);
          const gap = sumCosts - cDiff;
          h.check(`${key}: Σ costs vs C(q_end)−C(q0) within 0.01×sells`, gap, 0, { tol: 0.01 * sells + 1e-9 });
          h.check(`${key}: floor rounding never favors the trader (Σcost ≥ ΔC)`, gap >= -1e-9, true);

          h.check(`${key}: market account = Σ signed trade costs`, cents(m.account_balance), cents(sumCosts));
          const mkLedger = await db.one<{ s: number; n: number }>(
            "select coalesce(sum(amount), 0)::float8 as s, count(*)::int as n from public.ledger_entries where account_id = $1 and type = 'trade'",
            [m.account_id],
          );
          h.check(`${key}: market account trade ledger sums to Σcost`, cents(mkLedger.s), cents(sumCosts));
          h.check(`${key}: one market-side trade ledger row per trade`, mkLedger.n, trades.length);
        }
        h.check("every ledger txn is 2 rows summing to 0", await jq.badTxns(jollyId()), 0);
        const bals = await accountBalances(jq, jollyId());
        h.check("every balance = ledger sum", bals.accounts.every((a) => cents(a.balance) === cents(a.ledger_sum)), true);
        h.check("Σ balances = 0", bals.sum, 0);
      },
    );

    // ---- S18 standings as a member ---------------------------------------------------------
    await step(
      "S18",
      "Standings page, header rank chip, board leaderboard, /app card and Members balances match currentStandings",
      ["route:standings", "standings:current", "ui:standings-card", "ui:header-rank", "ui:board-leaderboard", "ui:app-card-rank", "ui:members-list", "ui:header-balance", "analytics:standings_viewed"],
      async () => {
        const jid = jollyId();
        const input = await jq.standingsInput(jid);
        const expected = currentStandings(input);
        const bobId = await uid("bob");
        const bobRow = expected.find((s) => s.userId === bobId)!;

        const tr = tracking(bob.page, "standings_viewed");
        await bob.page.goto(`/j/${jid}/standings`, { waitUntil: "domcontentloaded" });
        await tr;
        await bob.page.getByRole("heading", { name: "Standings", level: 1 }).waitFor({ timeout: 60_000 });

        const rows = await bob.page.locator("table tbody tr").evaluateAll((trs) => trs.map((tr) => Array.from(tr.querySelectorAll("td")).map((td) => (td.textContent ?? "").trim())));
        h.check("standings table row count", rows.length, expected.length);
        for (let i = 0; i < expected.length; i++) {
          const exp = expected[i];
          const row = rows[i] ?? [];
          const display = exp.displayName || exp.username;
          h.check(`row ${i + 1}: rank`, parseInt(row[0] ?? "", 10), exp.rank);
          h.check(`row ${i + 1}: member ${display}`, (row[1] ?? "").startsWith(display), true);
          if (exp.userId === bobId) h.check("own row is marked 'you'", (row[1] ?? "").includes("you"), true);
          h.check(`row ${i + 1}: net worth ${formatTokens(exp.netWorth)}`, ((row[2] ?? "").match(/^([\d,]+\.\d{2})/) ?? [])[1], formatTokens(exp.netWorth));
          h.check(`row ${i + 1}: cash ${formatTokens(exp.cash)}`, ((row[3] ?? "").match(/^([\d,]+\.\d{2})/) ?? [])[1], formatTokens(exp.cash));
          h.check(`row ${i + 1}: in play ${formatTokens(exp.positionsValue)}`, ((row[4] ?? "").match(/^([\d,]+\.\d{2})/) ?? [])[1], formatTokens(exp.positionsValue));
        }

        const chip = bob.page.locator('header a[aria-label^="Rank "]');
        h.check("header rank chip aria-label", await chip.getAttribute("aria-label"), `Rank ${bobRow.rank} of ${expected.length}. Open standings.`);
        h.check("header rank chip text", norm(await chip.innerText()), `#${bobRow.rank}/${expected.length}`);
        h.check("header balance = DB balance", norm(await bob.page.locator('header [title="Your tokens in this Jolly"]').innerText()).includes(formatTokens(bobRow.cash)), true);

        const card = norm(await bob.page.locator("section").first().innerText());
        h.check("standings card shows your rank", card.includes(`#${bobRow.rank}`) && card.includes(`of ${expected.length}`), true);
        h.check("standings card shows your net worth", card.includes(formatTokens(bobRow.netWorth)), true);

        // Board sidebar leaderboard.
        await openBoard(bob.page, jid);
        const aside = bob.page.locator("aside");
        await aside.waitFor({ state: "visible" });
        const lbItems = (await aside.locator("ol li").evaluateAll((els) => els.map((e) => (e.textContent ?? "").replace(/\s+/g, " ").trim()))).filter((t) => t.length > 0);
        for (const exp of expected.slice(0, 8)) {
          const display = exp.displayName || exp.username;
          const item = lbItems.find((t) => t.includes(display));
          h.check(`board leaderboard: ${display} ${formatTokens(exp.netWorth)}`, Boolean(item && item.includes(formatTokens(exp.netWorth))), true);
        }

        // /app Jolly card rank.
        await bob.page.goto("/app", { waitUntil: "domcontentloaded" });
        const cardLink = bob.page.locator(`a[href="/j/${jid}"]`);
        await cardLink.waitFor({ timeout: 60_000 });
        const cardText = norm(await cardLink.innerText());
        h.check("/app card shows '#rank of N'", cardText.includes(`#${bobRow.rank} of ${expected.length}`), true);
        h.check("/app card shows your cash", cardText.includes(formatTokens(bobRow.cash)), true);

        // Owner's Members page lists every member at their ledger balance.
        await owner.page.goto(`/j/${jid}/members`, { waitUntil: "domcontentloaded" });
        await hydrated(owner.page, 'section[aria-labelledby="members-heading"] ul > li');
        const items = await owner.page.locator('section[aria-labelledby="members-heading"] ul > li').evaluateAll((els) => els.map((e) => (e.textContent ?? "").replace(/\s+/g, " ").trim()));
        const members = await jq.members(jid);
        h.check("members list count", items.length, members.length);
        for (const m of members) {
          const item = items.find((t) => t.includes(m.display_name));
          h.check(`members list: ${m.display_name} shows ${formatTokens(m.balance)}`, Boolean(item && item.includes(formatTokens(m.balance))), true);
        }
      },
    );

    // ---- verification helpers for settlement ------------------------------------------------
    const verifyResolve = async (
      key: MarketKey,
      winningPos: number,
      before: { market: Awaited<ReturnType<JollyQueries["market"]>>; outcomes: OutcomeRow[]; accounts: AccountRow[]; positions: PositionRow[]; trades: Awaited<ReturnType<JollyQueries["trades"]>> },
      resolvedBy: string,
      writeup: string,
      tag: string,
    ) => {
      const mid = marketId(key);
      const winner = before.outcomes[winningPos];
      const memberRows = await jq.members(jollyId());
      const acctOfUser = (uid: string) => memberRows.find((m) => m.user_id === uid)!.account_id;
      const [marketAfter, positionsAfter, accountsAfter, resolutions, payouts, sweeps] = await Promise.all([
        jq.market(mid),
        jq.positions(mid),
        jq.accounts(jollyId()),
        db.rows<{ winning_outcome_id: string; writeup_md: string; resolved_by: string }>("select winning_outcome_id, writeup_md, resolved_by from public.resolutions where market_id = $1", [mid]),
        jq.ledgerByRef(mid, "payout"),
        jq.ledgerByRef(mid, "sweep"),
      ]);

      h.check(`${tag}: market status resolved`, marketAfter.status, "resolved");
      h.check(`${tag}: version +1`, marketAfter.version, before.market.version + 1);
      h.check(`${tag}: resolved_at set`, marketAfter.resolved_at !== null, true);
      h.check(`${tag}: resolution row`, resolutions.map((r) => [r.winning_outcome_id, r.writeup_md, r.resolved_by]), [[winner.id, writeup, resolvedBy]]);

      // Expected payouts: round(shares, 2) for every holder of the winning outcome.
      const expectedPayouts = new Map<string, number>();
      for (const p of before.positions.filter((x) => x.outcome_id === winner.id && x.shares > 0)) {
        const amount = roundTokens(p.shares);
        if (amount > 0) expectedPayouts.set(acctOfUser(p.user_id), (expectedPayouts.get(acctOfUser(p.user_id)) ?? 0) + amount);
      }
      const actualPayouts = new Map<string, number>();
      for (const l of payouts) if (l.amount > 0) actualPayouts.set(l.account_id, (actualPayouts.get(l.account_id) ?? 0) + l.amount);
      const payoutRows = (m: Map<string, number>) => [...m.entries()].map(([a, v]) => [a, cents(v)] as [string, number]).sort((x, y) => x[0].localeCompare(y[0]));
      h.check(`${tag}: payout ledger = round(shares,2) per winner`, payoutRows(actualPayouts), payoutRows(expectedPayouts));

      let totalPayout = 0;
      for (const [acct, amt] of expectedPayouts) {
        totalPayout += amt;
        const beforeB = before.accounts.find((a) => a.id === acct)!.balance;
        const afterB = accountsAfter.find((a) => a.id === acct)!.balance;
        h.check(`${tag}: winner ${acct.slice(0, 8)} balance +${amt}`, cents(afterB) - cents(beforeB), cents(amt));
      }
      for (const a of before.accounts.filter((x) => x.kind === "user")) {
        if (expectedPayouts.has(a.id)) continue;
        h.check(`${tag}: non-winner ${a.id.slice(0, 8)} balance unchanged`, cents(accountsAfter.find((x) => x.id === a.id)!.balance), cents(a.balance));
      }

      const winningLeft = positionsAfter.filter((p) => p.outcome_id === winner.id && p.shares > 0);
      h.check(`${tag}: winning positions zeroed`, winningLeft.map((p) => p.shares), []);
      const allLeft = positionsAfter.filter((p) => p.shares > 0);
      h.check(`${tag}: all positions zeroed after resolution`, allLeft.map((p) => [p.user_id, p.outcome_id, p.shares]), []);

      const sumCosts = before.trades.reduce((s, t) => s + t.cost, 0);
      const expectedSweep = before.market.account_balance - totalPayout;
      const sweepRows = sweeps.map((l) => [l.account_id, cents(l.amount)]).sort((x, y) => String(x[0]).localeCompare(String(y[0])));
      const marketSweep = sweeps.filter((l) => l.account_id === before.market.account_id).reduce((s, l) => s + l.amount, 0);
      // The market account's sweep row is −(its balance before the sweep) in both directions.
      h.check(`${tag}: sweep moves market remainder ${cents(expectedSweep)}c to/from treasury`, cents(marketSweep), -cents(expectedSweep));
      h.check(`${tag}: sweep rows are a balanced pair (or none when 0)`, sweepRows.length === 0 && cents(expectedSweep) === 0 ? true : sweepRows.length === 2 && cents(sweeps.reduce((s, l) => s + l.amount, 0)) === 0, true);
      h.check(`${tag}: market account ends at 0`, cents(marketAfter.account_balance), 0);

      const subsidy = maxSubsidy(before.outcomes.map((o) => o.initial_q), before.market.b);
      const mmLoss = totalPayout - sumCosts;
      const roundingAllowance = 0.005 * expectedPayouts.size + 1e-6;
      h.check(`${tag}: market-maker loss ${mmLoss.toFixed(2)} ≤ maxSubsidy ${subsidy.toFixed(2)} (+payout rounding)`, mmLoss <= subsidy + roundingAllowance, true);

      const bals = await accountBalances(jq, jollyId());
      h.check(`${tag}: Σ balances = 0 after settlement`, bals.sum, 0);
      h.check(`${tag}: every balance = ledger sum after settlement`, bals.accounts.every((a) => cents(a.balance) === cents(a.ledger_sum)), true);
      h.check(`${tag}: ledger txns balanced`, await jq.badTxns(jollyId()), 0);
    };

    // ---- S19 owner resolves binary with markdown write-up + evidence PNG -------------------
    await step(
      "S19",
      "Owner resolves the binary market as Yes with a markdown write-up and an uploaded PNG evidence file",
      [
        "route:resolve",
        "rpc:resolve_market",
        "rpc:add_resolution_evidence",
        "ui:evidence",
        "ui:markdown",
        "ui:resolved",
        "settle:payouts",
        "settle:winners-zeroed",
        "settle:losers-zeroed",
        "settle:sweep",
        "lmsr:mm-loss-bound",
        "edge:trade-409-closed",
        "analytics:other",
        "analytics:market_resolved",
      ],
      async () => {
        const jid = jollyId();
        const mid = marketId("binary");
        const png = solidPng(32, 32, [16, 120, 80]);
        const sha = sha256Hex(png);
        const fileName = `e2e-${runId}.png`;
        const writeup = "## Result\n\nThe **Yes** side wins the synthetic market.\n\n- Verified by: [source](https://example.com/source)\n";

        await owner.page.goto(`/j/${jid}/m/${mid}/resolve`, { waitUntil: "domcontentloaded" });
        await hydrated(owner.page, 'textarea[aria-label="Write-up (markdown)"]');
        const before = { market: await jq.market(mid), outcomes: await jq.outcomes(mid), accounts: await jq.accounts(jid), positions: await jq.positions(mid), trades: await jq.trades(mid) };

        await owner.page.fill('textarea[aria-label="Write-up (markdown)"]', writeup);
        await owner.page.locator('[role="group"][aria-label="Editor mode"]').getByRole("button", { name: "preview", exact: true }).click();
        const preview = owner.page.locator('[class*="min-h-40"]');
        await preview.getByRole("heading", { name: "Result" }).waitFor({ timeout: 15_000 });
        h.check("markdown preview renders heading", await preview.locator("h2").innerText(), "Result");
        h.check("markdown preview renders bold", await preview.locator("strong").innerText(), "Yes");
        const link = preview.locator('a[href="https://example.com/source"]');
        h.check("markdown link text", await link.innerText(), "source");
        h.check("markdown link rel includes nofollow", ((await link.getAttribute("rel")) ?? "").includes("nofollow"), true);
        h.check("markdown link target _blank", await link.getAttribute("target"), "_blank");

        const trUpload = tracking(owner.page, "evidence_uploaded");
        await owner.page.locator('input[type="file"]').setInputFiles({ name: fileName, mimeType: "image/png", buffer: png });
        await owner.page.getByText(fileName, { exact: false }).first().waitFor({ timeout: 30_000 });
        await trUpload;
        await owner.page.getByText(`sha256 ${sha}`, { exact: false }).first().waitFor({ timeout: 30_000 });
        const ev = await poll(async () => {
          const r = await db.rows<{ storage_path: string; file_name: string; content_type: string; size_bytes: number; sha256: string; uploaded_by: string }>(
            "select storage_path, file_name, content_type, size_bytes, sha256, uploaded_by from public.resolution_evidence where market_id = $1",
            [mid],
          );
          return r.length === 1 ? r[0] : null;
        }, 10_000, 200);
        h.check("evidence row recorded", ev.value, {
          storage_path: ev.value?.storage_path,
          file_name: fileName,
          content_type: "image/png",
          size_bytes: png.length,
          sha256: sha,
          uploaded_by: await uid("owner"),
        });
        h.check("evidence stored under <jolly>/<market>/", Boolean(ev.value?.storage_path.startsWith(`${jid}/${mid}/`)), true);
        const stored = await jq.storageObjects(`${jid}/${mid}/`);
        h.check("storage object exists with PNG size", stored.map((o) => o.size), [png.length]);

        await owner.page.locator('[role="radiogroup"][aria-label="Winning outcome"] button[role="radio"]').nth(0).click();
        const trResolve = tracking(owner.page, "market_resolved");
        await owner.page.getByRole("button", { name: "Resolve and pay out" }).click();
        await owner.page.waitForURL((u) => u.pathname === `/j/${jid}` && u.searchParams.get("m") === mid, { timeout: 60_000 });
        await trResolve;
        const dialog = owner.page.getByRole("dialog");
        await dialog.waitFor({ state: "visible", timeout: 60_000 });
        await dialog.getByText("Resolved Yes").waitFor({ timeout: 30_000 });

        const paid = await poll(async () => {
          const t = norm(await dialog.locator("section").first().innerText());
          return t.includes("Paid out:") ? t : null;
        }, 12_000, 250);
        const banner = paid.value ?? norm(await dialog.locator("section").first().innerText());
        h.check("UI resolved banner names winner and resolver", banner.includes(`Resolved ${before.outcomes[0].label}`) && banner.includes(`by ${owner.displayName}`), true);
        h.check("UI shows Paid out", banner.includes("Paid out:"), true);
        h.check("UI resolved write-up markdown visible", await dialog.locator("h2", { hasText: "Result" }).count() > 0 && await dialog.locator("strong", { hasText: "Yes" }).count() > 0, true);
        const img = dialog.locator(`img[alt="${fileName}"]`);
        await img.waitFor({ timeout: 30_000 });
        h.check("UI evidence image rendered via signed URL", await img.isVisible(), true);

        await verifyResolve("binary", 0, before, await uid("owner"), writeup, "resolve binary");

        // A settled market should not keep showing a stale position for a losing holder.
        await openBoard(bob.page, jid, mid);
        const bobsDialog = bob.page.getByRole("dialog");
        await bobsDialog.getByText("Resolved Yes").waitFor({ timeout: 30_000 });
        await bobsDialog.getByText("This market is settled.").waitFor({ timeout: 30_000 });
        const staleHeading = await bobsDialog.getByRole("heading", { name: "Your position" }).count();
        h.check("settled binary modal shows no stale 'Your position' for loser bob", staleHeading, 0);

        // Payouts shown in the UI match the winning holders.
        const rows = await jq.ledgerByRef(mid, "payout");
        const memberRows = await jq.members(jid);
        for (const l of rows.filter((x) => x.amount > 0)) {
          const m = memberRows.find((x) => x.account_id === l.account_id);
          if (!m) continue;
          h.check(`UI Paid out lists ${m.display_name} +${formatTokens(l.amount)}`, banner.includes(`${m.display_name} +${formatTokens(l.amount)}`), true);
        }

        const client = await nodeClient(cfg, bob);
        const { data, error } = await client.functions.invoke("trade", { body: { marketId: mid, outcomeId: before.outcomes[0].id, side: "buy", amount: 1 } });
        void data;
        let status = 0;
        let code: string | undefined;
        if (error instanceof FunctionsHttpError) {
          status = error.context.status;
          code = ((await error.context.json().catch(() => ({}))) as { code?: string }).code;
        }
        h.check("trade on resolved market → 409 JM409", [status, code], [409, "JM409"]);
      },
    );

    // ---- S20 alice (market author) resolves the multi market -------------------------------
    await step(
      "S20",
      "Market-author member Alice resolves her multiple-choice market as Green",
      ["route:resolve", "rpc:resolve_market", "ui:resolved", "settle:payouts", "settle:winners-zeroed", "settle:losers-zeroed", "settle:sweep", "lmsr:mm-loss-bound", "analytics:market_resolved"],
      async () => {
        const jid = jollyId();
        const mid = marketId("multi");
        const writeup = "Green won — synthetic test resolution by the market author.";
        await alice.page.goto(`/j/${jid}/m/${mid}/resolve`, { waitUntil: "domcontentloaded" });
        await hydrated(alice.page, 'textarea[aria-label="Write-up (markdown)"]');
        const before = { market: await jq.market(mid), outcomes: await jq.outcomes(mid), accounts: await jq.accounts(jid), positions: await jq.positions(mid), trades: await jq.trades(mid) };
        await alice.page.fill('textarea[aria-label="Write-up (markdown)"]', writeup);
        await alice.page.locator('[role="radiogroup"][aria-label="Winning outcome"] button[role="radio"]').nth(1).click();
        const tr = tracking(alice.page, "market_resolved");
        await alice.page.getByRole("button", { name: "Resolve and pay out" }).click();
        await alice.page.waitForURL((u) => u.pathname === `/j/${jid}` && u.searchParams.get("m") === mid, { timeout: 60_000 });
        await tr;
        const dialog = alice.page.getByRole("dialog");
        await dialog.getByText("Resolved Green").waitFor({ timeout: 30_000 });
        const paid = await poll(async () => (norm(await dialog.innerText()).includes("Paid out:") ? true : null), 12_000, 250);
        h.check("UI shows resolved Green + Paid out", paid.ok, true);
        await verifyResolve("multi", 1, before, await uid("alice"), writeup, "resolve multi");
      },
    );

    // ---- S21 owner cancels the third market ------------------------------------------------
    await step(
      "S21",
      "Owner cancels the third market via the resolve page; refunds = max(0, net cost)",
      ["route:resolve", "rpc:cancel_market", "ui:cancelled", "settle:refunds", "settle:cancel-zeroed", "settle:sweep", "lmsr:mm-loss-bound", "edge:trade-409-closed", "analytics:market_cancelled"],
      async () => {
        const jid = jollyId();
        const mid = marketId("cancel");
        const reason = "Synthetic cancellation — ambiguous question.";
        await owner.page.goto(`/j/${jid}/m/${mid}/resolve`, { waitUntil: "domcontentloaded" });
        await hydrated(owner.page, 'textarea[aria-label="Write-up (markdown)"]');
        await owner.page.locator("summary", { hasText: "Cancel instead" }).click();
        await owner.page.fill('textarea[aria-label="Cancellation reason"]', reason);
        const before = { market: await jq.market(mid), outcomes: await jq.outcomes(mid), accounts: await jq.accounts(jid), positions: await jq.positions(mid), trades: await jq.trades(mid) };
        const tr = tracking(owner.page, "market_cancelled");
        await owner.page.getByRole("button", { name: "Cancel market and refund" }).click();
        await owner.page.waitForURL((u) => u.pathname === `/j/${jid}` && u.searchParams.get("m") === mid, { timeout: 60_000 });
        await tr;
        const dialog = owner.page.getByRole("dialog");
        await dialog.getByText("Cancelled — everyone's net cost was refunded.").waitFor({ timeout: 30_000 });
        const modalText = norm(await dialog.innerText());
        h.check("UI cancelled banner + reason", modalText.includes("Cancelled — everyone's net cost was refunded.") && modalText.includes(reason), true);

        const memberRows = await jq.members(jid);
        const acctOfUser = (u: string) => memberRows.find((m) => m.user_id === u)!.account_id;
        const nets = new Map<string, number>();
        for (const t of before.trades) {
          const acct = acctOfUser(t.user_id);
          nets.set(acct, (nets.get(acct) ?? 0) + t.cost);
        }
        const expectedRefunds = new Map<string, number>();
        for (const [acct, net] of nets) if (net > 0) expectedRefunds.set(acct, Math.round(net * 100) / 100);
        let totalRefunds = 0;
        for (const v of expectedRefunds.values()) totalRefunds += v;

        const [marketAfter, positionsAfter, accountsAfter, refunds, sweeps] = await Promise.all([
          jq.market(mid),
          jq.positions(mid),
          jq.accounts(jid),
          jq.ledgerByRef(mid, "refund"),
          jq.ledgerByRef(mid, "sweep"),
        ]);
        h.check("cancelled: status", marketAfter.status, "cancelled");
        h.check("cancelled: version +1", marketAfter.version, before.market.version + 1);
        h.check("cancelled: reason stored", marketAfter.cancel_reason, reason);
        const refundMap = new Map<string, number>();
        for (const l of refunds) if (l.amount > 0) refundMap.set(l.account_id, (refundMap.get(l.account_id) ?? 0) + l.amount);
        const rowsOf = (m: Map<string, number>) => [...m.entries()].map(([a, v]) => [a, cents(v)] as [string, number]).sort((x, y) => x[0].localeCompare(y[0]));
        h.check("refunds = max(0, net cost) per trader", rowsOf(refundMap), rowsOf(expectedRefunds));
        for (const [acct, amt] of expectedRefunds) {
          const beforeB = before.accounts.find((a) => a.id === acct)!.balance;
          const afterB = accountsAfter.find((a) => a.id === acct)!.balance;
          h.check(`refundee ${acct.slice(0, 8)} balance +${amt}`, cents(afterB) - cents(beforeB), cents(amt));
        }
        h.check("all positions zeroed on cancel", positionsAfter.filter((p) => p.shares > 0).map((p) => p.shares), []);
        const expectedSweep = before.market.account_balance - totalRefunds;
        const marketSweep = sweeps.filter((l) => l.account_id === before.market.account_id).reduce((s, l) => s + l.amount, 0);
        h.check("sweep moves market remainder to/from treasury", cents(marketSweep), -cents(expectedSweep));
        h.check("market account ends at 0", cents(marketAfter.account_balance), 0);
        const sumCosts = before.trades.reduce((s, t) => s + t.cost, 0);
        const subsidy = maxSubsidy(before.outcomes.map((o) => o.initial_q), before.market.b);
        const mmLoss = totalRefunds - sumCosts;
        h.check(`cancelled: market-maker loss ${mmLoss.toFixed(2)} ≤ maxSubsidy ${subsidy.toFixed(2)}`, mmLoss <= subsidy + 1e-6, true);
        const bals = await accountBalances(jq, jid);
        h.check("Σ balances = 0 after cancel", bals.sum, 0);
        h.check("every balance = ledger sum after cancel", bals.accounts.every((a) => cents(a.balance) === cents(a.ledger_sum)), true);

        const client = await nodeClient(cfg, bob);
        const { error } = await client.functions.invoke("trade", { body: { marketId: mid, outcomeId: before.outcomes[0].id, side: "buy", amount: 1 } });
        let status = 0;
        let code: string | undefined;
        if (error instanceof FunctionsHttpError) {
          status = error.context.status;
          code = ((await error.context.json().catch(() => ({}))) as { code?: string }).code;
        }
        h.check("trade on cancelled market → 409 JM409", [status, code], [409, "JM409"]);
      },
    );

    // ---- S22 final balances and ledger invariants ------------------------------------------
    await step(
      "S22",
      "Final money invariants: every user balance = 100 + Σ ledger, settled market accounts 0, Σ jolly = 0",
      ["inv:conservation", "inv:balance-eq-ledger", "inv:txn-pairs", "inv:user-nonneg", "inv:treasury-mint", "inv:market-account"],
      async () => {
        const jid = jollyId();
        const bals = await accountBalances(jq, jid);
        const members = await jq.members(jid);
        h.check("Σ balances = 0", bals.sum, 0);
        for (const a of bals.accounts) {
          h.check(`account ${a.kind} ${a.id.slice(0, 8)} balance = ledger sum`, cents(a.balance), cents(a.ledger_sum));
        }
        for (const m of members) {
          const a = accountsOf(bals.accounts, "user", m.user_id)!;
          const nonGrant = a.ledger_sum - a.grant_sum;
          h.check(`${m.username}: granted 100 and balance = 100 + Σ ledger`, [cents(a.grant_sum), cents(a.balance), cents(100 + nonGrant)], [10000, cents(a.balance), cents(a.balance)]);
          h.check(`${m.username}: balance non-negative`, a.balance >= 0, true);
        }
        const markets = await Promise.all((["binary", "multi", "cancel"] as const).map((k) => jq.market(marketId(k))));
        h.check("all markets settled", markets.map((m) => m.status).sort(), ["cancelled", "resolved", "resolved"]);
        h.check("all market accounts 0", markets.map((m) => cents(m.account_balance)), [0, 0, 0]);
        h.check("no negative user balances", bals.accounts.filter((a) => a.kind === "user").every((a) => a.balance >= 0), true);
        h.check("every ledger txn is two rows summing to 0", await jq.badTxns(jid), 0);
        h.check("outstanding positions zero in resolved/cancelled markets", (await Promise.all(markets.map((m) => jq.positions(m.id)))).flat().filter((p) => p.shares > 0).length, 0);
      },
    );

    // ---- S23 settled standings + analytics events ------------------------------------------
    await step(
      "S23",
      "Post-settlement standings equal cash; analytics events recorded for every funnel step",
      [
        "route:standings",
        "standings:settled",
        "ui:header-rank",
        "rpc:track_event",
        "analytics:signup_completed",
        "analytics:jolly_created",
        "analytics:invite_accepted",
        "analytics:trade_completed",
        "analytics:market_resolved",
        "analytics:market_cancelled",
        "analytics:standings_viewed",
        "analytics:invite_viewed",
        "analytics:market_created",
        "analytics:other",
      ],
      async () => {
        const jid = jollyId();
        const expected = currentStandings(await jq.standingsInput(jid));
        h.check("settled standings: net worth = cash for all", expected.every((s) => cents(s.netWorth) === cents(s.cash) && s.positionsValue === 0), true);

        const carolId = await uid("carol");
        const carolRow = expected.find((s) => s.userId === carolId)!;
        const tr = tracking(carol.page, "standings_viewed");
        await carol.page.goto(`/j/${jid}/standings`, { waitUntil: "domcontentloaded" });
        await tr;
        await carol.page.getByRole("heading", { name: "Standings", level: 1 }).waitFor({ timeout: 60_000 });
        const rows = await carol.page.locator("table tbody tr").evaluateAll((trs) => trs.map((tr) => Array.from(tr.querySelectorAll("td")).map((td) => (td.textContent ?? "").trim())));
        h.check("standings rows after settlement", rows.length, expected.length);
        for (let i = 0; i < expected.length; i++) {
          const exp = expected[i];
          const row = rows[i] ?? [];
          h.check(`settled row ${i + 1}: rank`, parseInt(row[0] ?? "", 10), exp.rank);
          h.check(`settled row ${i + 1}: net worth = cash ${formatTokens(exp.cash)}`, ((row[2] ?? "").match(/^([\d,]+\.\d{2})/) ?? [])[1], formatTokens(exp.cash));
          h.check(`settled row ${i + 1}: in play 0.00`, ((row[4] ?? "").match(/^([\d,]+\.\d{2})/) ?? [])[1], "0.00");
        }
        const chip = carol.page.locator('header a[aria-label^="Rank "]');
        h.check("settled header rank chip", norm(await chip.innerText()), `#${carolRow.rank}/${expected.length}`);

        const userIds = await Promise.all(EXPECTED_ACTORS.map((p) => uid(p)));
        const anonIds = EXPECTED_ACTORS.map((p) => anonIdOf(runId, p));
        const countsTo = (rows: { name: string; n: number }[]) => Object.fromEntries(rows.map((r) => [r.name, r.n]));
        const want: Record<string, number> = {
          signup_completed: 5,
          jolly_created: 1,
          invite_accepted: 3,
          trade_completed: state.tradeCount,
          market_resolved: 2,
          market_cancelled: 1,
          market_created: 3,
          invite_link_created: 2,
          market_maker_granted: 1,
          evidence_uploaded: 1,
        };
        const got = await poll(async () => {
          const c = countsTo(await jq.analyticsCounts(userIds, anonIds));
          return Object.entries(want).every(([k, v]) => (c[k] ?? 0) >= v) ? c : null;
        }, 20_000, 500);
        const c = got.value ?? countsTo(await jq.analyticsCounts(userIds, anonIds));
        for (const [k, v] of Object.entries(want)) h.check(`analytics ${k} recorded`, c[k] ?? 0, v);

        h.check("analytics standings_viewed recorded (≥2 views)", (c.standings_viewed ?? 0) >= 2, true);
        h.check("analytics invite_viewed recorded (≥5 views incl. signed-out)", (c.invite_viewed ?? 0) >= 5, true);

        const views = await jq.analyticsEvents(userIds, anonIds, "invite_viewed");
        const states = new Set(views.map((v) => String(v.props.state)));
        h.check("invite_viewed states include valid and invalid", states.has("valid") && states.has("invalid"), true);
        h.check("signed-out invite views carry pinned anon ids", views.some((v) => v.user_id === null && v.anon_id !== null), true);
        for (const p of ["alice", "bob", "carol", "outsider"] as const) {
          h.check(`pinned anon id used by ${p}`, views.some((v) => v.anon_id === anonIdOf(runId, p)), true);
        }
        const signups = await jq.analyticsEvents(userIds, anonIds, "signup_completed");
        const viaInvite = new Map(signups.map((s) => [s.user_id, s.props.via_invite]));
        h.check("signup_completed props via_invite per persona", [viaInvite.get(await uid("owner")), viaInvite.get(await uid("alice")), viaInvite.get(await uid("outsider"))], [false, true, false]);
      },
    );

    // Analytics for the latest actions (cancel, standings) still flush asynchronously; the last
    // step leaves them a beat before the final checks above already polled.
    for (const s of h.steps) if (s.status !== "pass" && s.status !== "skipped") console.log(`step ${s.id} ${s.status}`);
  } catch (e) {
    if (e instanceof AbortRun) aborted = e.message;
    else throw e;
  } finally {
    // Cleanup always runs: remove evidence objects, purge the synthetic Jolly and users, then audit.
    try {
      const known = state.jollyId ? [state.jollyId] : [];
      await h.step("S24", "Cleanup: remove evidence objects, purge synthetic Jolly and users", ["ops:cleanup"], async () => {
        const found = await discoverRun(db, runId, { jollyIds: known });
        const evidence = (
          await Promise.all(found.jollyIds.map((id) => db.rows<{ name: string }>("select name from storage.objects where bucket_id = 'evidence' and name like $1", [`${id}/%`])))
        ).flat();
        const users = found.userIds.length ? await db.rows<{ id: string }>("select id from auth.users where id = any($1::uuid[])", [found.userIds]) : [];
        cleanup = await cleanupRun(cfg, db, runId, { jollyIds: known });
        h.check("cleanup errors", cleanup.errors, []);
        h.check("evidence objects removed", cleanup.evidenceRemoved.length, evidence.length);
        h.check("synthetic Jolly purged", cleanup.jolliesPurged.map((j) => j.id).sort(), [...found.jollyIds].sort());
        h.check("synthetic users purged (every run user found)", cleanup.usersPurged, users.length);
      });
    } catch (e) {
      console.error("cleanup threw:", e);
    }
    try {
      const artifacts = {
        runId,
        jollyIds: state.jollyId ? [state.jollyId] : [],
        userIds: Object.values(state.userIds).filter((x): x is string => Boolean(x)),
        anonIds: EXPECTED_ACTORS.map((p) => anonIdOf(runId, p)),
      };
      await h.step("S25", "Artifact audit (read-only SQL): zero rows for the run", ["ops:audit"], async () => {
        audit = await auditRun(db, artifacts);
        for (const row of audit) h.check(`audit ${row.table} = 0`, row.count, 0);
        h.check("audit total rows left", audit.reduce((s, r) => s + r.count, 0), 0);
      });
    } catch (e) {
      console.error("audit threw:", e);
    }
    if (browser) await browser.close().catch(() => undefined);
    await db.close().catch(() => undefined);
  }

  const report = buildReport(h, {
    baseUrl: cfg.baseUrl,
    supabaseHost: new URL(cfg.supabaseUrl).host,
    startedAt,
    aborted,
    cleanup,
    audit,
  });
  const paths = writeReports(REPORTS_DIR, report);
  const s = report.summary;
  console.log("");
  console.log(`run ${runId}: steps ${s.stepsPassed}/${s.steps} passed · checks ${s.checksPassed}/${s.checks} passed (${s.checksFailed} failed)`);
  console.log(`coverage: ${s.featuresCovered}/${s.features} covered, ${s.featuresPassing} passing`);
  console.log(`audit: ${s.auditRowsLeft === null ? "not run" : `${s.auditRowsLeft} rows left`}`);
  console.log(`report: ${path.relative(process.cwd(), paths.md)} · ${path.relative(process.cwd(), paths.json)}`);
  if (report.failures.length) {
    console.log("failures:");
    for (const f of report.failures) console.log(`  ${f.step} ${f.label}: expected ${JSON.stringify(f.expected)}, got ${JSON.stringify(f.actual)}`);
  }
  return s.checksFailed === 0 && !aborted && s.auditRowsLeft === 0 ? 0 : 1;
}

void main().catch((e) => {
  console.error(e instanceof Error ? (e.stack ?? e.message) : e);
  process.exitCode = 1;
});
