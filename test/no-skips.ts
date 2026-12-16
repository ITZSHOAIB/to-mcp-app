// Fails a test run in which any test ended skipped or todo, however it was switched off (`.skip`, `.todo`,
// `.skipIf`, a chained modifier or `skip()` in its body): every test, the threat-model ones included, must run
// in CI. A run filtered with `-t` skips the rest on purpose, so it is left alone.
import type { Reporter, TestModule, Vitest } from "vitest/node";

export class NoSkips implements Reporter {
  private filtered = false;

  onInit(vitest: Vitest) {
    this.filtered = Boolean(vitest.config.testNamePattern);
  }

  onTestRunEnd(modules: ReadonlyArray<TestModule>) {
    if (this.filtered) return;
    const skipped = modules.flatMap((module) =>
      [...module.children.allTests()]
        .filter((test) => test.result().state === "skipped")
        .map((test) => `${test.module.relativeModuleId}: ${test.fullName}`),
    );
    if (!skipped.length) return;
    console.error(`These tests did not run; every test must:\n  ${skipped.join("\n  ")}`);
    process.exitCode = 1;
  }
}
