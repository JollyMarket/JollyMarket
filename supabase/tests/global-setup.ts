import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import type { TestProject } from "vitest/node";

const TEST_DB = "jollymarket_test";

/**
 * Creates a throwaway database on DATABASE_URL's server, applies the Supabase stub and every migration.
 * DATABASE_URL must point at a disposable local/CI Postgres — never the production project.
 */
export default async function setup(project: TestProject) {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl) throw new Error("DATABASE_URL is required (see scripts/with-test-db.sh)");
  if (/supabase\.(co|com)/.test(adminUrl)) throw new Error("refusing to run DB tests against a Supabase host");

  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`drop database if exists ${TEST_DB} with (force)`);
  await admin.query(`create database ${TEST_DB}`);
  await admin.end();

  const url = new URL(adminUrl);
  url.pathname = `/${TEST_DB}`;
  const db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  const root = join(import.meta.dirname, "..");
  await db.query(readFileSync(join(root, "tests", "bootstrap.sql"), "utf8"));
  const migrations = readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort();
  for (const file of migrations) {
    try {
      await db.query(readFileSync(join(root, "migrations", file), "utf8"));
    } catch (e) {
      throw new Error(`migration ${file} failed: ${(e as Error).message}`);
    }
  }
  await db.end();
  project.provide("testDatabaseUrl", url.toString());
}

declare module "vitest" {
  export interface ProvidedContext {
    testDatabaseUrl: string;
  }
}
