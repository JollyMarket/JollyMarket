import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const SUPABASE_DIR = join(import.meta.dirname, "..");

/** Migration files in apply order (the same order `supabase db push` uses). */
export function migrationFiles(): string[] {
  return readdirSync(join(SUPABASE_DIR, "migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

/**
 * (Re)creates database `name` on adminUrl's server and applies the Supabase stub plus every migration.
 * adminUrl must point at a disposable local/CI Postgres — never the production project.
 * Returns the new database's connection string.
 */
export async function buildReferenceDb(adminUrl: string, name: string): Promise<string> {
  if (/supabase\.(co|com)/.test(adminUrl)) throw new Error("refusing to build a reference database on a Supabase host");

  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`drop database if exists ${name} with (force)`);
  await admin.query(`create database ${name}`);
  await admin.end();

  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  try {
    await db.query(readFileSync(join(SUPABASE_DIR, "tests", "bootstrap.sql"), "utf8"));
    for (const file of migrationFiles()) {
      try {
        await db.query(readFileSync(join(SUPABASE_DIR, "migrations", file), "utf8"));
      } catch (e) {
        throw new Error(`migration ${file} failed: ${(e as Error).message}`);
      }
    }
  } finally {
    await db.end();
  }
  return url.toString();
}
