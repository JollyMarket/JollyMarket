import type { TestProject } from "vitest/node";
import { buildReferenceDb } from "./reference-db.ts";

/** Creates a throwaway database on DATABASE_URL's server with the Supabase stub and every migration. */
export default async function setup(project: TestProject) {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl) throw new Error("DATABASE_URL is required (see scripts/with-test-db.sh)");
  project.provide("testDatabaseUrl", await buildReferenceDb(adminUrl, "jollymarket_test"));
}

declare module "vitest" {
  export interface ProvidedContext {
    testDatabaseUrl: string;
  }
}
