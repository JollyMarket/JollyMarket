import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@shared": fileURLToPath(new URL("./supabase/functions/_shared", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts", "supabase/functions/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["supabase/functions/_shared/**/*.ts", "src/lib/**/*.ts"],
      exclude: ["**/*.test.ts"],
      reporter: ["text", "json-summary"],
      thresholds: {
        // Market math is test-critical: 100% or the run fails. See docs/testing.md.
        "supabase/functions/_shared/lmsr.ts": {
          statements: 100,
          branches: 100,
          functions: 100,
          lines: 100,
        },
        "supabase/functions/_shared/trade-plan.ts": {
          statements: 100,
          branches: 100,
          functions: 100,
          lines: 100,
        },
        "supabase/functions/_shared/evidence.ts": {
          statements: 100,
          branches: 100,
          functions: 100,
          lines: 100,
        },
        "supabase/functions/_shared/agent-auth.ts": {
          statements: 100,
          branches: 100,
          functions: 100,
          lines: 100,
        },
      },
    },
    passWithNoTests: true,
  },
});
