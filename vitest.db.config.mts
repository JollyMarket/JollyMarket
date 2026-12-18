import { defineConfig } from "vitest/config";

// Database tests: Supabase stub + all migrations on a throwaway Postgres (DATABASE_URL). See docs/testing.md.
export default defineConfig({
  test: {
    include: ["supabase/tests/**/*.test.ts"],
    globalSetup: ["supabase/tests/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
