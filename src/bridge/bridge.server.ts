// The bridge tool (ADR 0006): one app-only tool per app carries the View's own requests to the app's routes.
// Any MCP client can call it, so every call is untrusted input and the route table is what authorizes it.
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import type { AuthInfo, CallToolResult, McpServer } from "@modelcontextprotocol/server";
import { compile } from "path-to-regexp";
import { z } from "zod";
import {
  type BridgeErrorCode,
  type BridgeResponse,
  type BridgeRoute,
  bridgeToolName,
  REQUEST_HEADERS,
  RESPONSE_HEADERS,
} from "./bridge.contract.js";
import { compileRoutes, type MatchedRoute, matchRoute } from "./routes.server.js";

export type ForwardRequest = {
  method: "GET";
  route: { id: string; params: Record<string, string> };
  query: [string, string][];
  /** The View's request headers that passed the allowlist. */
  headers: Headers;
};

export type ForwardContext = {
  /**
   * Sends the request to `base` plus the route's own path, with its params encoded, its query and its headers.
   * `init` adds headers or overrides fields. Redirects are not followed.
   */
  send(base: string, init?: RequestInit): Promise<Response>;
  authInfo: AuthInfo | undefined;
  /** Aborts when the MCP request is cancelled. */
  signal: AbortSignal;
};

/** Makes the real API call for a request that passed the route checks. Its status reaches the component unchanged. */
export type Forward = (req: ForwardRequest, ctx: ForwardContext) => Promise<Response> | Response;

const BridgeArgs = z
  .object({
    method: z.string().max(16),
    path: z.string().max(2048),
    query: z.array(z.tuple([z.string().max(200), z.string().max(2048)])).max(100),
    headers: z.record(z.string().max(100), z.string().max(4096)),
  })
  .strict();

const BridgeResult = z.object({
  status: z.number().int(),
  statusText: z.string(),
  headers: z.array(z.tuple([z.string(), z.string()])),
  body: z.object({ encoding: z.literal("utf8"), data: z.string() }),
});

export function registerBridge(
  server: McpServer,
  { app, routes, uri, forward }: { app: string; routes: BridgeRoute[]; uri: string; forward: Forward },
) {
  const compiled = compileRoutes(app, routes);
  registerAppTool(
    server,
    bridgeToolName(app),
    {
      description: `Carries the ${app} View's own requests to its declared routes.`,
      inputSchema: BridgeArgs,
      outputSchema: BridgeResult,
      _meta: { ui: { resourceUri: uri, visibility: ["app"] } },
    },
    async (args: z.infer<typeof BridgeArgs>, ctx): Promise<CallToolResult> => {
      const matched = matchRoute(compiled, args);
      if (!matched) return failure("route_denied", `${args.method} ${args.path} matches no route of ${app}`);
      const headers = allowed(Object.entries(args.headers), REQUEST_HEADERS);
      const signal = ctx.mcpReq.signal;
      let response: BridgeResponse;
      try {
        const upstream = await forward(
          {
            method: "GET",
            route: { id: matched.route.id, params: matched.params },
            query: matched.query,
            headers: new Headers(headers),
          },
          { authInfo: ctx.http?.authInfo, signal, send: (base, init) => send(base, matched, headers, signal, init) },
        );
        if (!(upstream instanceof Response)) throw new TypeError("forward must return a Response");
        response = {
          status: upstream.status,
          statusText: upstream.statusText,
          headers: allowed([...upstream.headers], RESPONSE_HEADERS),
          body: { encoding: "utf8", data: await upstream.text() },
        };
      } catch {
        // The error itself stays on the server: it may name upstream hosts or credentials.
        return failure("forward_failed", `the forward hook of ${app} failed on ${matched.route.id}`);
      }
      return {
        content: [{ type: "text", text: `HTTP ${response.status} ${matched.route.id}` }],
        structuredContent: response,
      };
    },
  );
}

function send(
  base: string,
  matched: MatchedRoute,
  headers: [string, string][],
  signal: AbortSignal,
  init: RequestInit = {},
) {
  const root = new URL(base);
  const prefix = root.pathname.replace(/\/$/, "");
  // compile() encodes each param, so a param can never change the path's shape (ADR 0009).
  const url = new URL(prefix + compile(matched.route.pattern)(matched.params), root.origin);
  if (url.origin !== root.origin || !url.pathname.startsWith(`${prefix}/`)) {
    throw new Error("to-mcp-app: the upstream URL escaped its base.");
  }
  for (const [key, value] of matched.query) url.searchParams.append(key, value);
  const merged = new Headers(headers);
  new Headers(init.headers).forEach((value, key) => {
    merged.set(key, value);
  });
  return fetch(url, { method: "GET", redirect: "manual", signal, ...init, headers: merged });
}

const allowed = (headers: [string, string][], names: ReadonlySet<string>): [string, string][] =>
  headers.flatMap(([name, value]) => (names.has(name.toLowerCase()) ? [[name.toLowerCase(), value]] : []));

const failure = (code: BridgeErrorCode, why: string): CallToolResult => ({
  isError: true,
  content: [{ type: "text", text: `${code}: ${why}` }],
});
