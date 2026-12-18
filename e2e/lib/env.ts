import { existsSync } from "node:fs";
import path from "node:path";

/** Repo root: the npm scripts run from it (`npm run e2e:synthetic`). */
export const ROOT = process.cwd();
export const REPORTS_DIR = path.join(ROOT, "e2e", "reports");

export interface Config {
  baseUrl: string;
  supabaseUrl: string;
  publishableKey: string;
  /** Service role: Storage removal + purge RPCs only. */
  secretKey: string;
  /** Direct Postgres: read-only SELECTs only (the session is forced read-only). */
  dbUrl: string;
  headless: boolean;
}

/** Loads `.env` and `.env.local` (values are never printed) and validates the keys the suite needs. */
export function loadConfig(): Config {
  if (!existsSync(path.join(ROOT, "package.json")) || !existsSync(path.join(ROOT, "e2e"))) {
    throw new Error("run the e2e suite from the repository root (npm run e2e:synthetic)");
  }
  for (const f of [".env", ".env.local"]) {
    const p = path.join(ROOT, f);
    if (existsSync(p)) process.loadEnvFile(p);
  }
  const env = process.env;
  const cfg = {
    baseUrl: (env.E2E_BASE_URL ?? "http://localhost:3300").replace(/\/$/, ""),
    supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL ?? env.SUPABASE_URL ?? "",
    publishableKey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? env.SUPABASE_PUBLISHABLE_KEY ?? "",
    secretKey: env.SUPABASE_SECRET_KEY ?? "",
    dbUrl: env.SUPABASE_DIRECT_CONNECTION_STRING ?? "",
    headless: env.E2E_HEADED !== "1",
  };
  const missing = Object.entries({
    "NEXT_PUBLIC_SUPABASE_URL | SUPABASE_URL": cfg.supabaseUrl,
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | SUPABASE_PUBLISHABLE_KEY": cfg.publishableKey,
    SUPABASE_SECRET_KEY: cfg.secretKey,
    SUPABASE_DIRECT_CONNECTION_STRING: cfg.dbUrl,
  })
    .filter(([, v]) => !v)
    .map(([k]) => k);
  if (missing.length) throw new Error(`missing credentials in .env: ${missing.join(", ")}`);
  return cfg;
}
