import { defineConfig } from "vitest/config";
import { NoSkips } from "./test/no-skips.js";

export default defineConfig({
  test: {
    reporters: ["default", new NoSkips()],
    include: ["test/**/*.e2e.test.ts"],
    testTimeout: 120_000,
    hookTimeout: 180_000,
    fileParallelism: false,
  },
});
