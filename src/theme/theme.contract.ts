// The host's theme in shadcn's words: which host variable each shadcn variable points at.
// Values are var() references, so a theme the host changes mid-session flows through.

const SHADCN_FROM_HOST: Record<string, string> = {
  "--background": "--color-background-primary",
  "--card": "--color-background-primary",
  "--popover": "--color-background-primary",
  "--foreground": "--color-text-primary",
  "--card-foreground": "--color-text-primary",
  "--popover-foreground": "--color-text-primary",
  "--primary": "--color-background-inverse",
  "--primary-foreground": "--color-text-inverse",
  "--secondary": "--color-background-secondary",
  "--muted": "--color-background-secondary",
  "--accent": "--color-background-secondary",
  "--secondary-foreground": "--color-text-primary",
  "--accent-foreground": "--color-text-primary",
  "--muted-foreground": "--color-text-secondary",
  "--destructive": "--color-text-danger",
  "--border": "--color-border-primary",
  "--input": "--color-border-primary",
  "--ring": "--color-ring-primary",
  "--radius": "--border-radius-md",
};

/**
 * The stylesheet that points shadcn variables at the host variables the host sent. The rest
 * are left out, so they fall back to the app's own CSS. `:root:root` outranks the app's
 * `:root` and `.dark` rules.
 */
export function shadcnVariables(provided: Iterable<string>): string {
  const sent = new Set(provided);
  const lines = Object.entries(SHADCN_FROM_HOST)
    .filter(([, host]) => sent.has(host))
    .map(([shadcn, host]) => `  ${shadcn}: var(${host});`);
  return lines.length ? `:root:root {\n${lines.join("\n")}\n}\n` : "";
}
