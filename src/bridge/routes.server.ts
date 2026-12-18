// Reject-first route matching (ADR 0009): refuse any path that could be read two ways, then match
// the canonical path against the app's routes and check every param and query key.
import { type MatchFunction, match } from "path-to-regexp";
import { type BridgeRoute, WRITE_METHODS } from "./bridge.contract.js";

export type CompiledRoute = {
  /** The route as declared, like `"GET /api/orders/:id"`. */
  id: string;
  method: string;
  pattern: string;
  /** True for a route declared with `write: true`: it may change data. */
  write: boolean;
  queryKeys: ReadonlySet<string>;
  match: MatchFunction<Partial<Record<string, string | string[]>>>;
};

export type MatchedRoute = { route: CompiledRoute; params: Record<string, string>; query: [string, string][] };

const PARAM = /^[A-Za-z0-9._~-]{1,200}$/;

/** Compiles an app's routes once, at startup; a route that cannot be read fails naming the app. */
export function compileRoutes(app: string, routes: BridgeRoute[]): CompiledRoute[] {
  const seen = new Set<string>();
  return routes.map(({ route, query, write }) => {
    const [method = "", pattern, ...rest] = route.trim().split(/\s+/);
    if ((method !== "GET" && !WRITE_METHODS.has(method)) || !pattern?.startsWith("/") || rest.length) {
      throw new Error(
        `to-mcp-app: route "${route}" of app "${app}" must be "<METHOD> /path/:param", with GET, POST, PUT, PATCH or DELETE.`,
      );
    }
    if (method === "GET" && write) {
      throw new Error(`to-mcp-app: route "${route}" of app "${app}" is GET, which cannot be a write route.`);
    }
    if (method !== "GET" && !write) {
      throw new Error(
        `to-mcp-app: route "${route}" of app "${app}" changes data, so it needs write: true. Routes are read-only otherwise.`,
      );
    }
    const id = `${method} ${pattern}`;
    if (seen.has(id)) throw new Error(`to-mcp-app: route "${id}" of app "${app}" is declared twice.`);
    seen.add(id);
    try {
      return {
        id: route,
        method,
        write: method !== "GET",
        pattern,
        queryKeys: new Set(query),
        match: match(pattern, { sensitive: true, trailing: false }),
      };
    } catch (error) {
      throw new Error(`to-mcp-app: route "${route}" of app "${app}" is not a valid path pattern.`, { cause: error });
    }
  });
}

/** The route a request may use, or `undefined` when it is denied. */
export function matchRoute(
  routes: CompiledRoute[],
  request: { method: string; path: string; query: [string, string][] },
): MatchedRoute | undefined {
  if (ambiguous(request.path)) return undefined;
  // HEAD reads what GET reads, so a GET route carries it.
  const method = request.method === "HEAD" ? "GET" : request.method;
  for (const route of routes) {
    if (route.method !== method) continue; // case-sensitive: "post" is not "POST"
    let found: ReturnType<CompiledRoute["match"]>;
    try {
      found = route.match(request.path);
    } catch {
      return undefined; // a param that cannot be decoded, like "%zz"
    }
    if (!found) continue;
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(found.params)) {
      if (typeof value !== "string" || !PARAM.test(value) || value === "." || value === "..") return undefined;
      params[key] = value;
    }
    const seen = new Set<string>();
    for (const [key] of request.query) {
      if (!route.queryKeys.has(key) || seen.has(key)) return undefined;
      seen.add(key);
    }
    return { route, params, query: request.query };
  }
  return undefined;
}

/** True when a path could mean something else after decoding or normalising. */
function ambiguous(path: string): boolean {
  if (!path.startsWith("/") || path.includes("//")) return true;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what this refuses.
  if (/[\\\u0000-\u001f\u007f ?#;]/.test(path) || /%(2f|5c|25|2e|00)/i.test(path)) return true;
  if (/(^|\/)\.{1,2}(\/|$)/.test(path)) return true;
  // The canonical form must equal the input: anything the URL parser would rewrite is ambiguous.
  return new URL(path, "https://bridge.invalid").pathname !== path;
}
