import { describe, expect, it } from "vitest";
import { shadcnVariables } from "./theme.contract.js";

describe("shadcnVariables", () => {
  it("points shadcn variables at the host variables they mean", () => {
    const css = shadcnVariables(["--color-background-primary", "--color-text-primary", "--border-radius-md"]);
    expect(css).toContain("--background: var(--color-background-primary);");
    expect(css).toContain("--card: var(--color-background-primary);");
    expect(css).toContain("--foreground: var(--color-text-primary);");
    expect(css).toContain("--card-foreground: var(--color-text-primary);");
    expect(css).toContain("--radius: var(--border-radius-md);");
  });

  it("maps only what the host sent, so the rest falls back to the app's own CSS", () => {
    const css = shadcnVariables(["--color-ring-primary"]);
    expect(css).toContain("--ring: var(--color-ring-primary);");
    expect(css).not.toContain("--background");
  });

  it("writes nothing when the host sent none of the mapped variables", () => {
    expect(shadcnVariables(["--color-unknown"])).toBe("");
  });
});
