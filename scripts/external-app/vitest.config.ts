import { defineConfig } from "vitest/config";

// The manual run of #19. Not in CI: the default and e2e configs never include scripts/.
export default defineConfig({
  test: { include: ["scripts/external-app/*.run.ts"], testTimeout: 120_000, hookTimeout: 180_000 },
});
