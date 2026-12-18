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
    },
    passWithNoTests: true,
  },
});
