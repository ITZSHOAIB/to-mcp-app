// The bridge tool (ADR 0006): one app-only tool per app carries the View's own requests to the app's routes.
// Any MCP client can call it, so every call is untrusted input and the route table is what authorizes it.
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import type { AuthInfo, CallToolResult, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { AuthRequired, type SecurityScheme, signInResult } from "../sign-in/sign-in.server.js";
import {
  type BridgeErrorCode,
  type BridgeResponse,
  type BridgeRoute,
  bridgeToolName,
  encodeBody,
  fromBase64,
  REQUEST_HEADERS,
  RESPONSE_HEADERS,
  utf8Text,
} from "./bridge.contract.js";
import { discard, type Limits, readCapped, within } from "./limits.server.js";
import type { FinishedCall } from "./log.server.js";
import { compileRoutes, matchRoute } from "./routes.server.js";
import { guardedFetch, upstream } from "./upstream.server.js";

export type ForwardRequest = {
  method: "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE";
  route: { id: string; params: Record<string, string> };
  query: [string, string][];
  /** The View's request headers that passed the allowlist. */
  headers: Headers;
  /** The request body: a string when it is UTF-8 text, bytes otherwise. Only write routes have one. */
  body: string | Uint8Array<ArrayBuffer> | undefined;
};

/** What `allow` and `getUserId`-aware hooks know about the caller. */
export type CallerContext = {
  /** What `getUserId` returned for the call; `undefined` when the app has no `getUserId`. */
  userId: string | undefined;
  authInfo: AuthInfo | undefined;
  /** Aborts when the MCP request is cancelled or the call runs out of time. */
  signal: AbortSignal;
};

export type ForwardContext = CallerContext & {
  /**
   * Sends the request to `base` plus the route's own path, with its params encoded, its query, its method and
   * its body. `init` adds headers or overrides fields, but not the method or redirects: the request's method
   * (the route's, or HEAD on a GET route) is sent and redirects are not followed. It refuses to send the MCP access token as it is (in the URL, a header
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
    // Its size is checked against `limits.requestBytes` in bytes, which a schema cannot count.
    body: z.string().optional(),
    bodyEncoding: z.literal("base64").optional(),
  })
  .strict();

const BridgeResult = z.object({
  status: z.number().int(),
  statusText: z.string(),
  headers: z.array(z.tuple([z.string(), z.string()])),
  body: z.object({ encoding: z.enum(["utf8", "base64"]), data: z.string() }),
});

type Seen = { routeId?: string; userId?: string };
type Failure = { code: BridgeErrorCode; why: string; signIn?: AuthRequired };

export function registerBridge(
  server: McpServer,
  {
    app,
    routes,
    uri,
    forward,
    getUserId,
    allow,
    limits,
    log,
    securitySchemes,
  }: {
    app: string;
    routes: BridgeRoute[];
    uri: string;
    forward: Forward;
    getUserId?: GetUserId;
    allow?: Allow;
    limits: Limits;
    log: (call: FinishedCall) => void;
    securitySchemes?: SecurityScheme[];
  },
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
      _meta: { ui: { resourceUri: uri, visibility: ["app"] }, ...(securitySchemes ? { securitySchemes } : {}) },
    },
    async (args: z.infer<typeof BridgeArgs>, ctx): Promise<CallToolResult> => {
      const started = performance.now();
      const seen: Seen = {};
      const outcome = await carry(args, ctx.http?.authInfo, ctx.mcpReq.signal, seen);
      log({
        ...seen,
        method: args.method,
        status: "code" in outcome ? outcome.code : outcome.status,
        latencyMs: Math.round(performance.now() - started),
      });
      if ("code" in outcome) {
        const text = `${outcome.code}: ${outcome.why}`;
        return outcome.signIn ? signInResult(outcome.signIn, text) : failure(text);
      }
      return {
        content: [{ type: "text", text: `HTTP ${outcome.status} ${seen.routeId}` }],
        structuredContent: outcome,
      };
    },
  );

  /** One bridged call, from route check to response. `seen` collects what the log needs, however the call ends. */
  async function carry(
    args: z.infer<typeof BridgeArgs>,
    authInfo: AuthInfo | undefined,
    cancelled: AbortSignal,
    seen: Seen,
  ): Promise<BridgeResponse | Failure> {
    const matched = matchRoute(compiled, args);
    if (!matched || (args.body !== undefined && !matched.route.write)) {
      return { code: "route_denied", why: `${args.method} ${args.path} matches no route of ${app}` };
    }
    seen.routeId = matched.route.id;
    const call = `the call to ${matched.route.id} of ${app}`;
    const tooLarge: Failure = {
      code: "request_too_large",
      why: `${call} has a body over ${limits.requestBytes} bytes`,
    };
    let body: ForwardRequest["body"] = args.body;
    if (args.body !== undefined && args.bodyEncoding === "base64") {
      // Checked by length first, so an oversized body is never decoded.
      if (args.body.length > Math.ceil(limits.requestBytes / 3) * 4) return tooLarge;
      const bytes = fromBase64(args.body);
      if (!bytes) return { code: "route_denied", why: `${call} has a body that is not base64` };
      if (bytes.length > limits.requestBytes) return tooLarge;
      body = utf8Text(bytes) ?? bytes;
    } else if (args.body !== undefined && Buffer.byteLength(args.body) > limits.requestBytes) {
      return tooLarge;
    }
    const headers = allowed(Object.entries(args.headers), REQUEST_HEADERS);
    let sendable: Headers;
    try {
      sendable = new Headers(headers); // throws on a value with a line break, say
    } catch {
      return { code: "route_denied", why: `${call} has a header value that cannot be sent` };
    }
    const request: ForwardRequest = {
      method: (args.method === "HEAD" ? "HEAD" : matched.route.method) as ForwardRequest["method"],
      route: { id: matched.route.id, params: matched.params },
      query: matched.query,
      headers: sendable,
      body,
    };

    const deadline = AbortSignal.timeout(limits.timeoutMs);
    const signal = AbortSignal.any([cancelled, deadline]);
    // The failure to report if the current step throws. None of them says why: the error stays on the server.
    let failed: Failure = { code: "not_allowed", why: `${call} was not allowed` };
    try {
      return await within(signal, async () => {
        // Who the call is for, and whether it may go on. Both fail closed.
        const userId = await resolveUser(getUserId, authInfo);
        seen.userId = userId;
        signal.throwIfAborted(); // a hook that answers late must not start the next step
        if (allow && (await allow(request, { userId, authInfo, signal })) !== true) throw new Error("not allowed");
        signal.throwIfAborted();

        failed = { code: "forward_failed", why: `the forward hook of ${app} failed on ${matched.route.id}` };
        const fetchUpstream = guardedFetch(authInfo?.token, signal);
        const result = await forward(request, {
          userId,
          authInfo,
          signal,
          fetch: fetchUpstream,
          send: async (base, init) =>
            fetchUpstream(upstream(base, matched.route.pattern, matched.params, matched.query), {
              body,
              ...init,
              method: request.method,
              headers: mergeHeaders(headers, init?.headers),
            }),
        });
        if (!(result instanceof Response)) throw new TypeError("forward must return a Response");
        if (signal.aborted) {
          discard(result);
          signal.throwIfAborted();
        }
        // A status outside this range, like that of Response.error(), is not one the View can rebuild.
        if (result.status < 200 || result.status > 599) throw new TypeError("forward returned no HTTP status");
        // HEAD gets headers only, whatever forward answered with.
        if (request.method === "HEAD") discard(result);
        const data =
          request.method === "HEAD" ? new Uint8Array() : await readCapped(result, limits.responseBytes, signal);
        if (data === undefined) {
          return { code: "response_too_large", why: `${call} got a body over ${limits.responseBytes} bytes` };
        }
        return {
          status: result.status,
          statusText: result.statusText,
          headers: allowed([...result.headers], RESPONSE_HEADERS),
          body: encodeBody(data),
        };
      });
    } catch (error) {
      // Whichever came first: the time limit, or the caller giving up.
      if (deadline.aborted && signal.reason === deadline.reason) {
        return { code: "timeout", why: `${call} took over ${limits.timeoutMs} ms` };
      }
      if (cancelled.aborted) return { code: "cancelled", why: `${call} was cancelled` };
      // Its description is written for the user, unlike any other error a hook throws.
      return error instanceof AuthRequired ? { code: "auth_required", why: error.message, signIn: error } : failed;
    }
  }
}

/** The user a call is for. With a `getUserId` hook, a call it gives no user for is refused, whatever the reason. */
export async function resolveUser(getUserId: GetUserId | undefined, authInfo: AuthInfo | undefined) {
  if (!getUserId) return undefined;
  let userId: string | undefined;
  try {
    userId = await getUserId(authInfo);
  } catch (error) {
    if (error instanceof AuthRequired) throw error;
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

const failure = (text: string): CallToolResult => ({ isError: true, content: [{ type: "text", text }] });
