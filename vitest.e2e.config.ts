import { configDefaults, defineConfig } from "vitest/config";
import { NoSkips } from "./test/no-skips.js";

export default defineConfig({
  test: {
    // Added to the defaults, which include github-actions annotations in CI.
    reporters: [...configDefaults.reporters, new NoSkips()],
    include: ["test/**/*.e2e.test.ts"],
    testTimeout: 120_000,
    hookTimeout: 180_000,
    fileParallelism: false,
  },
});
