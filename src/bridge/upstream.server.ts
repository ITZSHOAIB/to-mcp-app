// Upstream URLs (ADR 0006, 0007, 0009): the only way to make one is `upstream()`, and `ctx.fetch` sends
// only to a URL it made, so a value from the View cannot steer a request to another host or path.
import { compile } from "path-to-regexp";

// What each URL looked like when `upstream()` made it, so changing the URL object afterwards changes nothing.
const issued = new WeakMap<URL, string>();

/**
 * Builds an upstream URL from `base` (an origin and an optional path prefix), a path pattern and its params.
 * Each param is encoded, so it cannot change the path's shape; the result must stay on the base's origin and
 * under its path prefix, or this throws.
 */
export function upstream(
  base: string | URL,
  pattern: string,
  params: Record<string, string> = {},
  query: [string, string][] | Record<string, string> = [],
): URL {
  const root = new URL(base);
  if ((root.protocol !== "https:" && root.protocol !== "http:") || root.username || root.password) {
    throw new Error("to-mcp-app: an upstream base must be an http(s) URL without credentials in it.");
  }
  for (const value of Object.values(params)) {
    if (value === "." || value === "..") throw new Error("to-mcp-app: an upstream param cannot be a dot segment.");
  }
  const prefix = root.pathname.replace(/\/$/, "");
  // compile() encodes each param (ADR 0009).
  const url = new URL(prefix + compile(pattern)(params), root.origin);
  if (url.origin !== root.origin || !url.pathname.startsWith(`${prefix}/`)) {
    throw new Error("to-mcp-app: the upstream URL escaped its base.");
  }
  for (const [key, value] of Array.isArray(query) ? query : Object.entries(query)) url.searchParams.append(key, value);
  issued.set(url, url.href);
  return url;
}

/**
 * `fetch` for upstream calls, as `ctx.fetch`: it sends only to a URL from `upstream()`, follows no redirects
 * and refuses to send the MCP access token (ADR 0007), in the URL, a header or a body it can read.
 */
export function guardedFetch(token: string | undefined, signal: AbortSignal) {
  // async, so a refusal is a rejected promise like any fetch failure, not a throw before the caller can .catch.
  return async (url: URL, init: RequestInit = {}): Promise<Response> => {
    const href = url instanceof URL ? issued.get(url) : undefined;
    if (!href) throw new Error("to-mcp-app: ctx.fetch sends only to a URL made by upstream().");
    if (token) {
      const parts = [href, ...headerValues(init.headers), bodyText(init.body)];
      if (parts.some((part) => part.includes(token) || safeDecode(part).includes(token))) {
        throw new Error("to-mcp-app: the MCP access token must not go upstream.");
      }
    }
    // Last, so `init` cannot turn redirects back on or lift the call's time limit.
    const both = init.signal ? AbortSignal.any([signal, init.signal]) : signal;
    return fetch(href, { ...init, signal: both, redirect: "manual" });
  };
}

const headerValues = (headers: HeadersInit | undefined): string[] => [...new Headers(headers).values()];

function bodyText(body: RequestInit["body"]): string {
  if (body === undefined || body === null) return "";
  if (typeof body === "string") return body;
  if (body instanceof URLSearchParams) return body.toString();
  if (ArrayBuffer.isView(body) || body instanceof ArrayBuffer) return new TextDecoder().decode(body);
  throw new Error("to-mcp-app: ctx.fetch cannot check this kind of body for the MCP access token; send a string.");
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
