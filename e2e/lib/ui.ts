import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Config } from "./env";
import { displayNameOf, emailOf, randomPassword, type Persona } from "./ids";

export interface Actor {
  persona: Persona;
  email: string;
  displayName: string;
  password: string;
  anonId: string;
  ctx: BrowserContext;
  page: Page;
  /** Supabase client signed in as this actor (used for direct Edge Function / RPC probes). */
  client?: SupabaseClient;
  /** window.confirm messages this actor saw (all accepted). */
  dialogs: string[];
}

/**
 * Waits for a selector to be visible AND React to have hydrated the node it's in: a click before
 * hydration would either do nothing or (on a form) submit natively and put the password in the URL.
 */
export async function hydrated(page: Page, selector: string): Promise<void> {
  await page.locator(selector).first().waitFor({ state: "visible", timeout: 60_000 });
  await page.waitForFunction(
    (sel) => {
      const el = document.querySelector(sel);
      return (
        !!el &&
        Object.keys(el).some((k) => k.startsWith("__reactFiber$") || k.startsWith("__reactProps$"))
      );
    },
    selector,
    { timeout: 60_000 },
  );
}

export async function newActor(browser: Browser, cfg: Config, runId: string, persona: Persona, anonId: string): Promise<Actor> {
  const ctx = await browser.newContext({ baseURL: cfg.baseUrl, viewport: { width: 1280, height: 900 }, locale: "en-US" });
  await ctx.addInitScript((id) => {
    try {
      localStorage.setItem("jm_anon_id", id);
    } catch {
      // about:blank has no storage; every real page gets it before app code runs.
    }
  }, anonId);
  const page = await ctx.newPage();
  page.setDefaultTimeout(30_000);
  page.setDefaultNavigationTimeout(90_000);
  const dialogs: string[] = [];
  page.on("dialog", (d) => {
    dialogs.push(d.message());
    void d.accept();
  });
  return { persona, email: emailOf(runId, persona), displayName: displayNameOf(runId, persona), password: randomPassword(), anonId, ctx, page, dialogs };
}

export async function launch(cfg: Config): Promise<Browser> {
  return chromium.launch({ headless: cfg.headless });
}

/** Signs in an actor's Node-side Supabase client (for invoking Edge Functions / RPCs directly). */
export async function nodeClient(cfg: Config, actor: Actor): Promise<SupabaseClient> {
  if (actor.client) return actor.client;
  const client = createClient(cfg.supabaseUrl, cfg.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await client.auth.signInWithPassword({ email: actor.email, password: actor.password });
  if (error) throw new Error(`supabase sign-in failed for ${actor.persona}: ${error.message}`);
  actor.client = client;
  return client;
}

/** Starts waiting for a fire-and-forget `track_event` RPC request naming `event`. */
export function tracking(page: Page, event: string): Promise<void> {
  const hit = page.waitForRequest(
    (r) => r.url().includes("/rest/v1/rpc/track_event") && (r.postData() ?? "").includes(`"p_name":"${event}"`),
    { timeout: 15_000 },
  );
  return hit.then(() => undefined).catch(() => {
    console.warn(`  (no track_event request observed for ${event})`);
  });
}

/** Fills the /signup form (plain or with `?next=`) and waits for the post-signup landing. */
export async function signUp(page: Page, a: { email: string; displayName: string; password: string }, opts: { next?: string } = {}): Promise<void> {
  const url = opts.next ? `/signup?next=${encodeURIComponent(opts.next)}` : "/signup";
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await hydrated(page, 'input[name="email"]');
  await page.fill('input[name="email"]', a.email);
  await page.fill('input[name="displayName"]', a.displayName);
  await page.fill('input[name="password"]', a.password);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/signup"), { timeout: 60_000 }), page.getByRole("button", { name: "Create account" }).click()]);
}

/** Opens a Jolly board as this actor and waits for the page to hydrate. */
export async function openBoard(page: Page, jollyId: string, marketId?: string): Promise<void> {
  const url = `/j/${jollyId}${marketId ? `?m=${marketId}` : ""}`;
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.locator("h1").first().waitFor({ state: "visible", timeout: 60_000 });
  await page.waitForFunction(() => Object.keys(document.querySelector("main") ?? {}).some((k) => k.startsWith("__reactFiber$")), null, { timeout: 60_000 }).catch(() => undefined);
}
