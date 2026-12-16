// Direct fetch (ADR 0012): the origins a View may call itself, without the bridge.

/**
 * True for an exact https origin, like `"https://cdn.example.com"`: no path, no trailing slash, no wildcard. Each one
 * goes into the View's CSP and is let through the bridge as it is, so a pattern would widen both.
 */
export function isDirectOrigin(value: unknown): value is string {
  if (typeof value !== "string" || value.includes("*") || !URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" && url.origin === value;
}
