import { configDefaults, defineConfig } from "vitest/config";
import { NoSkips } from "./test/no-skips.js";

export default defineConfig({
  test: {
    // Added to the defaults, which include github-actions annotations in CI.
    reporters: [...configDefaults.reporters, new NoSkips()],
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "test/**/*.test.ts", "site/src/**/*.test.ts"],
    exclude: ["test/**/*.e2e.test.ts", "**/node_modules/**"],
    testTimeout: 60_000,
  },
});
