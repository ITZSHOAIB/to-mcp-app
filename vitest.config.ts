import { defineConfig } from "vitest/config";
import { NoSkips } from "./test/no-skips.js";

export default defineConfig({
  test: {
    reporters: ["default", new NoSkips()],
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "test/**/*.test.ts"],
    exclude: ["test/**/*.e2e.test.ts", "**/node_modules/**"],
    testTimeout: 60_000,
  },
});
