// The bridge tool (ADR 0006): one app-only tool per app carries the View's own requests to the app's routes.
// Any MCP client can call it, so every call is untrusted input and the route table is what authorizes it.
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import type { AuthInfo, CallToolResult, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  type BridgeErrorCode,
  type BridgeResponse,
  type BridgeRoute,
  bridgeToolName,
  REQUEST_HEADERS,
  RESPONSE_HEADERS,
} from "./bridge.contract.js";
import { compileRoutes, matchRoute } from "./routes.server.js";
import { guardedFetch, upstream } from "./upstream.server.js";

export type ForwardRequest = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  route: { id: string; params: Record<string, string> };
  query: [string, string][];
  /** The View's request headers that passed the allowlist. */
  headers: Headers;
  /** The request body as UTF-8 text. Only write routes have one. */
  body: string | undefined;
};

/** What `allow` and `getUserId`-aware hooks know about the caller. */
export type CallerContext = {
  /** What `getUserId` returned for the call; `undefined` when the app has no `getUserId`. */
  userId: string | undefined;
  authInfo: AuthInfo | undefined;
  /** Aborts when the MCP request is cancelled. */
  signal: AbortSignal;
};

export type ForwardContext = CallerContext & {
  /**
   * Sends the request to `base` plus the route's own path, with its params encoded, its query, its method and
   * its body. `init` adds headers or overrides fields, but not the method or redirects: the route's method is
   * sent and redirects are not followed. It refuses to send the MCP access token as it is (in the URL, a header
   * or a body it can read), not an encoded copy of it such as base64.
   */
  send(base: string, init?: RequestInit): Promise<Response>;
  /**
   * `fetch` for anything else, to a URL made by `upstream()`. It follows no redirects and refuses to send the
   * MCP access token as it is (in the URL, a header or a body it can read), not an encoded copy of it such as base64.
   */
  fetch(url: URL, init?: RequestInit): Promise<Response>;
};

/** Refuses a request before `forward` runs: `false` (or an error) denies it. Use it for rate limits and scopes. */
export type Allow = (req: ForwardRequest, ctx: CallerContext) => Promise<boolean> | boolean;

/** Names the user a call is for. The token's `clientId` names the AI host, not the user. */
export type GetUserId = (authInfo: AuthInfo | undefined) => Promise<string | undefined> | string | undefined;

/** Makes the real API call for a request that passed the route checks. Its status reaches the component unchanged. */
export type Forward = (req: ForwardRequest, ctx: ForwardContext) => Promise<Response> | Response;

const BridgeArgs = z
  .object({
    method: z.string().max(16),
    path: z.string().max(2048),
    query: z.array(z.tuple([z.string().max(200), z.string().max(2048)])).max(100),
    headers: z.record(z.string().max(100), z.string().max(4096)),
    body: z.string().max(1_000_000).optional(),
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
  {
    app,
    routes,
    uri,
    forward,
    getUserId,
    allow,
  }: { app: string; routes: BridgeRoute[]; uri: string; forward: Forward; getUserId?: GetUserId; allow?: Allow },
) {
  const compiled = compileRoutes(app, routes);
  const writes = compiled.filter((route) => route.write);
  registerAppTool(
    server,
    bridgeToolName(app),
    {
      description: `Carries the ${app} View's own requests to its declared routes.`,
      inputSchema: BridgeArgs,
      outputSchema: BridgeResult,
      // Derived from the route table: every method but POST replaces or removes what was there.
      annotations: writes.length
        ? { readOnlyHint: false, destructiveHint: writes.some((route) => route.method !== "POST") }
        : { readOnlyHint: true },
      _meta: { ui: { resourceUri: uri, visibility: ["app"] } },
    },
    async (args: z.infer<typeof BridgeArgs>, ctx): Promise<CallToolResult> => {
      const matched = matchRoute(compiled, args);
      if (!matched || (args.body !== undefined && !matched.route.write)) {
        return failure("route_denied", `${args.method} ${args.path} matches no route of ${app}`);
      }
      const headers = allowed(Object.entries(args.headers), REQUEST_HEADERS);
      const signal = ctx.mcpReq.signal;
      const authInfo = ctx.http?.authInfo;
      const request: ForwardRequest = {
        method: matched.route.method as ForwardRequest["method"],
        route: { id: matched.route.id, params: matched.params },
        query: matched.query,
        headers: new Headers(headers),
        body: args.body,
      };

      // Who the call is for, and whether it may go on. Both fail closed, and neither says why.
      let userId: string | undefined;
      try {
        userId = await resolveUser(getUserId, authInfo);
        if (allow && (await allow(request, { userId, authInfo, signal })) !== true) throw new Error("not allowed");
      } catch {
        return failure("not_allowed", `the call to ${matched.route.id} of ${app} was not allowed`);
      }

      let response: BridgeResponse;
      try {
        const fetchUpstream = guardedFetch(authInfo?.token, signal);
        const result = await forward(request, {
          userId,
          authInfo,
          signal,
          fetch: fetchUpstream,
          send: async (base, init) =>
            fetchUpstream(upstream(base, matched.route.pattern, matched.params, matched.query), {
              body: args.body,
              ...init,
              method: matched.route.method,
              headers: mergeHeaders(headers, init?.headers),
            }),
        });
        if (!(result instanceof Response)) throw new TypeError("forward must return a Response");
        response = {
          status: result.status,
          statusText: result.statusText,
          headers: allowed([...result.headers], RESPONSE_HEADERS),
          body: { encoding: "utf8", data: await result.text() },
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

/** The user a call is for. With a `getUserId` hook, a call it gives no user for is refused, whatever the reason. */
export async function resolveUser(getUserId: GetUserId | undefined, authInfo: AuthInfo | undefined) {
  if (!getUserId) return undefined;
  let userId: string | undefined;
  try {
    userId = await getUserId(authInfo);
  } catch (error) {
    // The hook's own message may name tokens or identity providers.
    throw new Error("to-mcp-app: getUserId failed; refusing the call.", { cause: error });
  }
  if (typeof userId !== "string" || !userId) {
    throw new Error("to-mcp-app: getUserId returned no user id; refusing the call.");
  }
  return userId;
}

function mergeHeaders(base: [string, string][], extra: HeadersInit | undefined) {
  const merged = new Headers(base);
  new Headers(extra).forEach((value, key) => {
    merged.set(key, value);
  });
  return merged;
}

const allowed = (headers: [string, string][], names: ReadonlySet<string>): [string, string][] =>
  headers.flatMap(([name, value]) => (names.has(name.toLowerCase()) ? [[name.toLowerCase(), value]] : []));

const failure = (code: BridgeErrorCode, why: string): CallToolResult => ({
  isError: true,
  content: [{ type: "text", text: `${code}: ${why}` }],
});
