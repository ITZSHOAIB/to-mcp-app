// The bridge tool, called the way any MCP client could call it: every call is checked on the server.
import { createHash, createHmac } from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { type AuthInfo, InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { type AppHandlers, type RegisterAppsOptions, registerApps } from "../app/app.server.js";
import { AuthRequired } from "../sign-in/sign-in.server.js";
import type { BridgeRoute } from "./bridge.contract.js";
import { upstream as upstreamUrl } from "./upstream.server.js";

let dir: string;
let upstream: Server;
let base: string;
let received: { method?: string; url?: string; headers?: IncomingHttpHeaders; body?: string } = {};
let hits = 0;
const token = "mcp-token-0123456789abcdef";
const authInfo: AuthInfo = { token, clientId: "claude", scopes: [], extra: { sub: "user-7" } };
const routes: BridgeRoute[] = [
  { route: "GET /api/orders", query: ["status"] },
  { route: "GET /api/orders/:id" },
  { route: "POST /api/orders/:id/refund", write: true },
  { route: "DELETE /api/orders/:id", write: true },
];

const writeApp = async (routes: BridgeRoute[]) => {
  const out = await mkdtemp(join(tmpdir(), "to-mcp-app-bridge-"));
  await writeFile(join(out, "orders.html"), "<!doctype html><title>orders</title>");
  await writeFile(
    join(out, "manifest.json"),
    JSON.stringify({
      version: 4,
      apps: [
        {
          name: "orders",
          description: "Show orders.",
          html: "orders.html",
          inputSchema: { type: "object", properties: {} },
          actions: [],
          routes,
        },
      ],
    }),
  );
  return out;
};

beforeAll(async () => {
  dir = await writeApp(routes);

  upstream = createServer(async (req, res) => {
    hits += 1;
    if (req.url === "/slow") return; // never answers
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    received = { method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString() };
    if (req.url?.includes("redirect")) return void res.writeHead(302, { location: "/api/orders/A-100" }).end();
    const missing = req.url?.includes("Z-404");
    res.writeHead(missing ? 404 : 200, missing ? "Not Found" : "OK", {
      "content-type": "application/json",
      etag: '"v1"',
      "set-cookie": "session=upstream",
      "www-authenticate": "Bearer",
      server: "upstream/1.0",
      "x-internal": "secret",
    });
    res.end(JSON.stringify(missing ? { error: "no such order" } : { id: "A-100" }));
  });
  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`;
});

afterAll(() => {
  upstream.closeAllConnections(); // "/slow" never answers
  return new Promise((resolve) => upstream.close(resolve));
});

const open: AppHandlers["open"] = () => ({ text: "Opened." });

type Hooks = Pick<RegisterAppsOptions, "getUserId" | "allow" | "limits" | "onLog" | "logSecret">;

async function connect(
  forward: AppHandlers["forward"],
  { auth, dir: appDir = dir, ...hooks }: Hooks & { auth?: AuthInfo; dir?: string } = {},
) {
  const server = new McpServer({ name: "test", version: "0.0.0" });
  registerApps(server, { dir: appDir, apps: { orders: { open, forward } }, ...hooks });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  if (auth) {
    // A real HTTP server gets this from its auth layer; here the transport stamps it on every request.
    const sendMessage = clientTransport.send.bind(clientTransport);
    clientTransport.send = (message, options) => sendMessage(message, { ...options, authInfo: auth });
  }
  const client = new Client({ name: "test-client", version: "0.0.0" });
  await client.connect(clientTransport);
  return client;
}

const call = (client: Client, args: Record<string, unknown>) =>
  client.callTool({
    name: "orders__fetch",
    arguments: { method: "GET", path: "/api/orders/A-100", query: [], headers: {}, ...args },
  });

const send: AppHandlers["forward"] = (_req, ctx) => ctx.send(base);

describe("the bridge tool", () => {
  it("is registered as an app-only tool of the app's View", async () => {
    const client = await connect(send);
    const { tools } = await client.listTools();
    const tool = tools.find((t) => t.name === "orders__fetch");
    expect(tool?._meta).toMatchObject({ ui: { resourceUri: "ui://orders/view.html", visibility: ["app"] } });
    expect(tool?.outputSchema).toMatchObject({ type: "object" });
  });

  it("hands forward the matched route, its params and query, and only allowlisted headers", async () => {
    const forward = vi.fn(async () => new Response("[]"));
    const client = await connect(forward);
    await call(client, {
      path: "/api/orders",
      query: [["status", "open"]],
      headers: {
        Accept: "application/json",
        authorization: "Bearer view-token",
        cookie: "a=b",
        "x-forwarded-for": "10.0.0.1",
        "x-http-method-override": "DELETE",
        host: "evil.example",
      },
    });
    expect(forward).toHaveBeenCalledOnce();
    const [req] = forward.mock.calls[0] as unknown as [{ headers: Headers }];
    expect(req).toMatchObject({
      method: "GET",
      route: { id: "GET /api/orders", params: {} },
      query: [["status", "open"]],
      body: undefined,
    });
    expect([...req.headers]).toEqual([["accept", "application/json"]]);
  });

  it("sends the request to the route's own path under the given base, with the forward hook's headers", async () => {
    const client = await connect((_req, ctx) =>
      ctx.send(`${base}/v1/`, { headers: { authorization: "Bearer server-token" } }),
    );
    await call(client, { path: "/api/orders", query: [["status", "open"]], headers: { authorization: "Bearer x" } });
    expect(received.url).toBe("/v1/api/orders?status=open");
    expect(received.headers?.authorization).toBe("Bearer server-token");
  });

  it("returns the upstream status, body and allowlisted headers, and only a summary for the model", async () => {
    const client = await connect(send);
    const result = await call(client, {});
    expect(result.isError).toBeFalsy();
    expect(result.content).toEqual([{ type: "text", text: "HTTP 200 GET /api/orders/:id" }]);
    expect(result.structuredContent).toEqual({
      status: 200,
      statusText: "OK",
      headers: [
        ["content-type", "application/json"],
        ["etag", '"v1"'],
      ],
      body: { encoding: "utf8", data: '{"id":"A-100"}' },
    });
  });

  it("never passes an upstream Location header to the View", async () => {
    const client = await connect((_req, ctx) => ctx.fetch(upstreamUrl(base, "/redirect")));
    const result = await call(client, {});
    const { status, headers } = result.structuredContent as { status: number; headers: [string, string][] };
    expect(status).toBe(302);
    expect(headers.map(([name]) => name)).not.toContain("location");
  });

  it("passes an upstream 404 through as a result, not an error", async () => {
    const client = await connect(send);
    const result = await call(client, { path: "/api/orders/Z-404" });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({
      status: 404,
      statusText: "Not Found",
      body: { encoding: "utf8", data: '{"error":"no such order"}' },
    });
  });

  it.each([
    ["an unknown route", { path: "/api/customers" }],
    ["a traversal", { path: "/api/orders/..%2Fadmin" }],
    ["a method no route declares", { method: "PUT" }],
    ["a write method on a read-only route", { method: "POST", path: "/api/orders" }],
    ["GET on a write-only route", { path: "/api/orders/A-100/refund" }],
    ["a body on a GET", { body: "{}" }],
    ["an unknown query key", { path: "/api/orders", query: [["admin", "1"]] }],
  ])("denies %s without calling forward", async (_, args) => {
    const forward = vi.fn(send);
    const client = await connect(forward);
    const result = await call(client, args);
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toMatch(/route_denied/);
    expect(forward).not.toHaveBeenCalled();
  });

  it("refuses arguments outside its input schema without calling forward", async () => {
    const forward = vi.fn(send);
    const client = await connect(forward);
    const result = await call(client, { body: "x" });
    expect(result.isError).toBe(true);
    expect(forward).not.toHaveBeenCalled();
  });

  it.each([
    [
      "throws",
      () => {
        throw new Error("upstream down");
      },
    ],
    ["returns something other than a Response", () => ({ status: 200 }) as unknown as Response],
  ])("fails as forward_failed when forward %s", async (_, forward) => {
    const client = await connect(forward);
    const result = await call(client, {});
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toMatch(/forward_failed/);
    expect(JSON.stringify(result.content)).not.toMatch(/upstream down/);
  });
});

describe("registerApps with routes", () => {
  it("fails when an app has routes but no forward hook", () => {
    const server = new McpServer({ name: "test", version: "0.0.0" });
    expect(() => registerApps(server, { dir, apps: { orders: { open } } })).toThrow(/"orders".*forward/);
  });
});

describe("registerApps without routes", () => {
  it("fails when an app without routes has a forward hook", async () => {
    const plain = await mkdtemp(join(tmpdir(), "to-mcp-app-plain-"));
    await writeFile(join(plain, "greeting.html"), "<!doctype html>");
    await writeFile(
      join(plain, "manifest.json"),
      JSON.stringify({
        version: 4,
        apps: [{ name: "greeting", description: "x", html: "greeting.html", inputSchema: {}, actions: [], routes: [] }],
      }),
    );
    const server = new McpServer({ name: "test", version: "0.0.0" });
    expect(() => registerApps(server, { dir: plain, apps: { greeting: { open, forward: send } } })).toThrow(
      /"greeting".*no routes/,
    );
  });
});

describe("write routes", () => {
  const refund = { method: "POST", path: "/api/orders/A-100/refund", body: '{"reason":"late"}' };

  it("hands forward the method and body of a write route, and ctx.send sends them upstream", async () => {
    const forward = vi.fn(send);
    const client = await connect(forward);
    const result = await call(client, { ...refund, headers: { "content-type": "application/json" } });
    expect(result.isError).toBeFalsy();
    const [req] = forward.mock.calls[0] as unknown as [{ headers: Headers }];
    expect(req).toMatchObject({
      method: "POST",
      route: { id: "POST /api/orders/:id/refund", params: { id: "A-100" } },
      body: '{"reason":"late"}',
    });
    expect(received).toMatchObject({ method: "POST", url: "/api/orders/A-100/refund", body: '{"reason":"late"}' });
    expect(received.headers?.["content-type"]).toBe("application/json");
  });

  it("sends a write route without a body when the component sent none", async () => {
    const client = await connect(send);
    await call(client, { method: "DELETE", path: "/api/orders/A-100" });
    expect(received).toMatchObject({ method: "DELETE", url: "/api/orders/A-100", body: "" });
  });

  it("denies a write method on a route that is not a write route, without calling forward", async () => {
    const forward = vi.fn(send);
    const client = await connect(forward);
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const result = await call(client, { method, path: "/api/orders", body: "{}" });
      expect(result.isError, method).toBe(true);
      expect(JSON.stringify(result.content)).toMatch(/route_denied/);
    }
    expect(forward).not.toHaveBeenCalled();
  });

  it("refuses a body over 1 MB", async () => {
    const forward = vi.fn(send);
    const client = await connect(forward);
    const result = await call(client, { ...refund, body: "x".repeat(1_000_001) });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toMatch(/request_too_large/);
    expect(forward).not.toHaveBeenCalled();
  });

  it("sends the route's method whatever forward asks for", async () => {
    const client = await connect((_req, ctx) => ctx.send(base, { method: "DELETE" }));
    await call(client, { path: "/api/orders" });
    expect(received.method).toBe("GET");
  });

  describe("tool hints, derived from the route table", () => {
    const hints = async (routes: BridgeRoute[]) => {
      const client = await connect(send, { dir: await writeApp(routes) });
      const { tools } = await client.listTools();
      return tools.find((t) => t.name === "orders__fetch")?.annotations;
    };

    it("marks an app with only read routes read-only", async () => {
      expect(await hints([{ route: "GET /api/orders" }])).toMatchObject({ readOnlyHint: true });
    });

    it("marks an app whose write routes only add data as not read-only and not destructive", async () => {
      expect(await hints([{ route: "GET /api/orders" }, { route: "POST /api/orders", write: true }])).toMatchObject({
        readOnlyHint: false,
        destructiveHint: false,
      });
    });

    it.each(["PUT", "PATCH", "DELETE"])("marks an app with a %s route destructive", async (method) => {
      expect(await hints([{ route: `${method} /api/orders/:id`, write: true }])).toMatchObject({
        readOnlyHint: false,
        destructiveHint: true,
      });
    });
  });
});

describe("credentials", () => {
  describe("getUserId", () => {
    it("gives forward and allow the user that getUserId names, from the call's auth info", async () => {
      const getUserId = vi.fn((info: AuthInfo | undefined) => info?.extra?.sub as string);
      const seen: unknown[] = [];
      const client = await connect(
        (_req, ctx) => {
          seen.push(ctx.userId, ctx.authInfo?.clientId);
          return ctx.send(base);
        },
        {
          auth: authInfo,
          getUserId,
          allow: (_req, ctx) => {
            seen.push(ctx.userId);
            return true;
          },
        },
      );
      const result = await call(client, {});
      expect(result.isError).toBeFalsy();
      expect(getUserId).toHaveBeenCalledWith(expect.objectContaining({ clientId: "claude" }));
      expect(seen).toEqual(["user-7", "user-7", "claude"]);
    });

    it("supports an async getUserId", async () => {
      let user: string | undefined;
      const client = await connect(
        (_req, ctx) => {
          user = ctx.userId;
          return ctx.send(base);
        },
        { auth: authInfo, getUserId: async () => "user-9" },
      );
      await call(client, {});
      expect(user).toBe("user-9");
    });

    it("leaves the user undefined when the app has no getUserId", async () => {
      let user: string | undefined = "unset";
      const client = await connect((_req, ctx) => {
        user = ctx.userId;
        return ctx.send(base);
      });
      await call(client, {});
      expect(user).toBeUndefined();
    });

    it.each([
      ["nothing", () => undefined],
      ["an empty string", () => ""],
      [
        "an error",
        () => {
          throw new Error("jwt expired");
        },
      ],
    ])("refuses the call without calling forward when getUserId gives %s", async (_, getUserId) => {
      const forward = vi.fn(send);
      const allow = vi.fn(() => true);
      const client = await connect(forward, { auth: authInfo, getUserId, allow });
      const result = await call(client, {});
      expect(result.isError).toBe(true);
      expect(JSON.stringify(result.content)).toMatch(/not_allowed/);
      expect(JSON.stringify(result.content)).not.toMatch(/jwt expired/);
      expect(forward).not.toHaveBeenCalled();
      expect(allow).not.toHaveBeenCalled();
    });

    it("does not look up the user for a call the route table denies", async () => {
      const getUserId = vi.fn(() => "user-7");
      const client = await connect(send, { auth: authInfo, getUserId });
      const result = await call(client, { path: "/api/customers" });
      expect(JSON.stringify(result.content)).toMatch(/route_denied/);
      expect(getUserId).not.toHaveBeenCalled();
    });
  });

  describe("the MCP access token never goes upstream", () => {
    const attempt = (run: (ctx: Parameters<NonNullable<AppHandlers["forward"]>>[1]) => Promise<Response>) =>
      connect(
        async (_req, ctx) => {
          try {
            return await run(ctx);
          } catch (error) {
            return new Response((error as Error).message, { status: 599 });
          }
        },
        { auth: authInfo },
      );
    const refused = async (client: Client) => {
      hits = 0;
      const result = await call(client, {});
      expect(result.structuredContent).toMatchObject({ status: 599 });
      expect(hits).toBe(0);
      return JSON.stringify(result.structuredContent);
    };

    it("refuses ctx.send with the token in a header", async () => {
      const client = await attempt((ctx) => ctx.send(base, { headers: { authorization: `Bearer ${token}` } }));
      expect(await refused(client)).not.toContain(token);
    });

    it("refuses ctx.fetch with the token in a header, the URL or a string body", async () => {
      for (const init of [
        { headers: { "x-api-key": token } },
        { headers: new Headers({ authorization: `Basic ${token}` }) },
        { headers: [["x-forwarded-token", token]] as [string, string][] },
        { method: "POST", body: `grant=${token}` },
        { method: "POST", body: new URLSearchParams({ subject_token: token }) },
        { method: "POST", body: new TextEncoder().encode(`t=${token}`) },
      ]) {
        const client = await attempt((ctx) => ctx.fetch(upstreamUrl(base, "/api/orders"), init));
        expect(await refused(client)).not.toContain(token);
      }
      const inUrl = await attempt((ctx) => ctx.fetch(upstreamUrl(base, "/api/orders", {}, { access_token: token })));
      await refused(inUrl);
    });

    it("refuses a body ctx.fetch cannot read, rather than sending it unchecked", async () => {
      const client = await attempt((ctx) =>
        ctx.fetch(upstreamUrl(base, "/api/orders"), { method: "POST", body: new Blob([token]) }),
      );
      await refused(client);
    });

    it("sends the server's own credential", async () => {
      const client = await attempt((ctx) => ctx.send(base, { headers: { authorization: "Bearer upstream-token" } }));
      const result = await call(client, {});
      expect(result.structuredContent).toMatchObject({ status: 200 });
      expect(received.headers?.authorization).toBe("Bearer upstream-token");
    });
  });

  describe("ctx.fetch", () => {
    it("reaches a URL built by upstream()", async () => {
      const client = await connect((_req, ctx) => ctx.fetch(upstreamUrl(base, "/api/orders/:id", { id: "A-100" })), {
        auth: authInfo,
      });
      const result = await call(client, {});
      expect(result.structuredContent).toMatchObject({ status: 200, body: { data: '{"id":"A-100"}' } });
    });

    it.each([
      ["a string", () => `${base}/api/orders`],
      ["a URL of its own making", () => new URL(`${base}/api/orders`)],
    ])("refuses %s, since upstream URLs come only from upstream()", async (_, url) => {
      hits = 0;
      const client = await connect(async (_req, ctx) => {
        try {
          return await ctx.fetch(url() as URL);
        } catch (error) {
          return new Response((error as Error).message, { status: 599 });
        }
      });
      const result = await call(client, {});
      expect(result.structuredContent).toMatchObject({ status: 599 });
      expect(hits).toBe(0);
    });

    it("sends to the URL upstream() built, even if the URL object is changed afterwards", async () => {
      const client = await connect((_req, ctx) => {
        const url = upstreamUrl(base, "/api/orders/:id", { id: "A-100" });
        url.host = "evil.example";
        return ctx.fetch(url);
      });
      const result = await call(client, {});
      expect(result.structuredContent).toMatchObject({ status: 200 });
      expect(received.url).toBe("/api/orders/A-100");
    });

    it("refuses with a rejected promise, so a .catch in forward sees it", async () => {
      hits = 0;
      const client = await connect(
        async (_req, ctx) => {
          const caught = (error: Error) => new Response(error.message, { status: 599 });
          const statuses: number[] = [];
          for (const attempt of [
            () => ctx.fetch(`${base}/api/orders` as unknown as URL),
            () => ctx.send(base, { headers: { authorization: `Bearer ${token}` } }),
            () => ctx.send("ftp://api.example.com"),
          ]) {
            statuses.push((await attempt().catch(caught)).status);
          }
          return new Response(statuses.join(","));
        },
        { auth: authInfo },
      );
      const result = await call(client, {});
      expect(result.structuredContent).toMatchObject({ body: { data: "599,599,599" } });
      expect(hits).toBe(0);
    });

    it("follows no redirects, for ctx.fetch and ctx.send", async () => {
      for (const run of [
        (ctx: Parameters<NonNullable<AppHandlers["forward"]>>[1]) =>
          ctx.fetch(upstreamUrl(base, "/redirect"), { redirect: "follow" }),
        (ctx: Parameters<NonNullable<AppHandlers["forward"]>>[1]) =>
          ctx.send(`${base}/redirect-via`, { redirect: "follow" }),
      ]) {
        hits = 0;
        const client = await connect((_req, ctx) => run(ctx));
        const result = await call(client, {});
        expect(result.structuredContent).toMatchObject({ status: 302 });
        expect(hits).toBe(1);
      }
    });
  });

  describe("allow", () => {
    it("runs before forward, with the request and the user, and lets the call through on true", async () => {
      const allow = vi.fn(() => true);
      const forward = vi.fn(send);
      const client = await connect(forward, { auth: authInfo, getUserId: () => "user-7", allow });
      await call(client, { path: "/api/orders/A-100/refund", method: "POST", body: "{}" });
      expect(allow).toHaveBeenCalledOnce();
      const [req, ctx] = allow.mock.calls[0] as unknown as [Record<string, unknown>, Record<string, unknown>];
      expect(req).toMatchObject({ method: "POST", route: { id: "POST /api/orders/:id/refund" }, body: "{}" });
      expect(ctx).toMatchObject({ userId: "user-7", authInfo: { clientId: "claude" } });
      expect(forward).toHaveBeenCalledOnce();
    });

    it.each([
      ["false", () => false],
      ["a promise of false", async () => false],
      [
        "an error",
        () => {
          throw new Error("limiter down");
        },
      ],
      ["something other than true", () => undefined as unknown as boolean],
    ])("denies the call without calling forward when allow gives %s", async (_, allow) => {
      const forward = vi.fn(send);
      const client = await connect(forward, { allow });
      const result = await call(client, {});
      expect(result.isError).toBe(true);
      expect(JSON.stringify(result.content)).toMatch(/not_allowed/);
      expect(JSON.stringify(result.content)).not.toMatch(/limiter down/);
      expect(forward).not.toHaveBeenCalled();
    });

    it("does not run for a call the route table denies", async () => {
      const allow = vi.fn(() => true);
      const client = await connect(send, { allow });
      await call(client, { path: "/api/customers" });
      expect(allow).not.toHaveBeenCalled();
    });
  });
});

const text = (result: { content?: unknown }) => JSON.stringify(result.content);
const never = () => new Promise<never>(() => {});

/** A response body sent in chunks, noting whether the reader gave up on it. */
function chunked(...chunks: string[]) {
  const state = { cancelled: false };
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const chunk = chunks.shift();
      if (chunk === undefined) return controller.close();
      controller.enqueue(new TextEncoder().encode(chunk));
    },
    cancel() {
      state.cancelled = true;
    },
  });
  return { response: new Response(body), state };
}

describe("body caps", () => {
  const refund = { method: "POST", path: "/api/orders/A-100/refund" };

  it("accepts a request body at the cap and refuses one byte over, counting UTF-8 bytes", async () => {
    const forward = vi.fn(async () => new Response("ok"));
    const client = await connect(forward, { limits: { requestBytes: 4 } });
    expect((await call(client, { ...refund, body: "éé" })).isError).toBeFalsy();
    const over = await call(client, { ...refund, body: "ééx" });
    expect(text(over)).toMatch(/request_too_large/);
    expect(forward).toHaveBeenCalledOnce();
  });

  it("lets requestBytes be raised above the default", async () => {
    const client = await connect(async () => new Response("ok"), { limits: { requestBytes: 2_000_000 } });
    expect((await call(client, { ...refund, body: "x".repeat(1_500_000) })).isError).toBeFalsy();
  });

  it("returns a response body at the cap whole", async () => {
    const client = await connect(() => chunked("ab", "cd").response, { limits: { responseBytes: 4 } });
    const result = await call(client, {});
    expect(result.structuredContent).toMatchObject({ body: { data: "abcd" } });
  });

  it("fails as response_too_large over the cap, stops reading, and sends no part of the body", async () => {
    const { response, state } = chunked("secret-1", "secret-2", "secret-3");
    const client = await connect(() => response, { limits: { responseBytes: 10 } });
    const result = await call(client, {});
    expect(result.isError).toBe(true);
    expect(text(result)).toMatch(/response_too_large/);
    expect(JSON.stringify(result)).not.toContain("secret-");
    expect(state.cancelled).toBe(true);
  });

  it("caps the response at 96,000 bytes by default", async () => {
    const client = await connect(() => new Response("x".repeat(96_001)));
    expect(text(await call(client, {}))).toMatch(/response_too_large/);
  });
});

describe("timeout", () => {
  const limits = { timeoutMs: 50 };

  it.each([
    ["forward ignores the signal", { forward: never }],
    ["the response body stalls", { forward: () => new Response(new ReadableStream()) }],
    ["getUserId hangs", { forward: send, getUserId: never }],
    ["allow hangs", { forward: send, allow: never }],
  ])("fails as timeout when %s", async (_, { forward, ...hooks }) => {
    const client = await connect(forward, { ...hooks, limits });
    const result = await call(client, {});
    expect(result.isError).toBe(true);
    expect(text(result)).toMatch(/timeout:/);
  });

  it.each([
    ["ctx.fetch", {}],
    ["ctx.fetch given a signal of its own", { signal: new AbortController().signal }],
  ])("aborts the upstream request of %s", async (_, init) => {
    let aborted: unknown;
    const client = await connect(
      (_req, ctx) =>
        ctx.fetch(upstreamUrl(base, "/slow"), init).catch((error) => {
          aborted = error;
          throw error;
        }),
      { limits },
    );
    expect(text(await call(client, {}))).toMatch(/timeout:/);
    await vi.waitFor(() => expect(aborted).toMatchObject({ name: "TimeoutError" }));
  });

  it("aborts ctx.signal, and drops a response that arrives too late", async () => {
    const { response, state } = chunked("late");
    let signal: AbortSignal | undefined;
    const client = await connect(
      async (_req, ctx) => {
        signal = ctx.signal;
        await new Promise((resolve) => setTimeout(resolve, 100));
        return response;
      },
      { limits },
    );
    expect(text(await call(client, {}))).toMatch(/timeout:/);
    expect(signal?.aborted).toBe(true);
    await vi.waitFor(() => expect(state.cancelled).toBe(true));
  });
});

describe("a late hook", () => {
  it.each(["getUserId", "allow"] as const)("never reaches forward once %s has used up the time", async (hook) => {
    const forward = vi.fn(send);
    let answer!: () => void;
    const late = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const hooks = { getUserId: () => late.then(() => "user-7"), allow: () => late.then(() => true) };
    const client = await connect(forward, { [hook]: hooks[hook], limits: { timeoutMs: 20 } });
    expect(text(await call(client, {}))).toMatch(/timeout:/);
    answer();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(forward).not.toHaveBeenCalled();
  });
});

describe("registerApps limits", () => {
  it("refuses a timeoutMs a timer cannot hold", () => {
    const server = new McpServer({ name: "test", version: "0.0.0" });
    expect(() =>
      registerApps(server, { dir, apps: { orders: { open, forward: send } }, limits: { timeoutMs: 2 ** 31 } }),
    ).toThrow(/timeoutMs.*2147483647/);
  });

  it.each(["requestBytes", "responseBytes", "timeoutMs"] as const)(
    "refuses a %s that is not a positive integer",
    (key) => {
      for (const value of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
        const server = new McpServer({ name: "test", version: "0.0.0" });
        expect(() =>
          registerApps(server, { dir, apps: { orders: { open, forward: send } }, limits: { [key]: value } }),
        ).toThrow(new RegExp(key));
      }
    },
  );

  it("refuses an empty logSecret", () => {
    const server = new McpServer({ name: "test", version: "0.0.0" });
    expect(() => registerApps(server, { dir, apps: { orders: { open, forward: send } }, logSecret: "" })).toThrow(
      /logSecret/,
    );
  });
});

describe("onLog", () => {
  const logged = async (options: Parameters<typeof connect>[1], args: Record<string, unknown> = {}, forward = send) => {
    const onLog = vi.fn();
    const client = await connect(forward, { ...options, onLog });
    await call(client, args);
    expect(onLog).toHaveBeenCalledOnce();
    return onLog.mock.calls[0]?.[0] as Record<string, unknown>;
  };
  const hmac = (secret: string, value: string) => createHmac("sha256", secret).update(value).digest("hex");
  const getUserId = () => "ada@example.com";

  it("logs route id, method, status, latency and the hashed user, and nothing else", async () => {
    const entry = await logged(
      { auth: authInfo, getUserId, logSecret: "log-secret" },
      {
        method: "POST",
        path: "/api/orders/A-100/refund",
        headers: { "accept-language": "secret-header" },
        body: "secret-body",
      },
    );
    expect(entry).toEqual({
      routeId: "POST /api/orders/:id/refund",
      method: "POST",
      status: 200,
      latencyMs: expect.any(Number),
      userHash: hmac("log-secret", "ada@example.com"),
    });
  });

  it("redacts the token, path params, query values, headers, bodies and the user id", async () => {
    const entry = await logged(
      { auth: authInfo, getUserId },
      {
        path: "/api/orders",
        query: [["status", "secret-query"]],
        headers: { accept: "secret-header", authorization: "Bearer secret-view-token" },
      },
      () => new Response("secret-body", { headers: { etag: "secret-etag" } }),
    );
    const line = JSON.stringify(entry);
    for (const secret of [token, "secret-", "ada@example.com", "claude", "?"]) expect(line).not.toContain(secret);
    expect((await logged({}, { path: "/api/orders/SECRET-ID" })).routeId).toBe("GET /api/orders/:id");
  });

  it("hashes with a key of the process when there is no logSecret, so the same user still matches", async () => {
    const first = await logged({ auth: authInfo, getUserId });
    const second = await logged({ auth: authInfo, getUserId });
    expect(first.userHash).toMatch(/^[0-9a-f]{64}$/);
    expect(second.userHash).toBe(first.userHash);
    expect(first.userHash).not.toBe(createHash("sha256").update("ada@example.com").digest("hex"));
  });

  it("leaves out the user when there is no getUserId", async () => {
    expect(await logged({ auth: authInfo })).not.toHaveProperty("userHash");
  });

  it("refuses and logs a header value that cannot be sent, without calling forward", async () => {
    const forward = vi.fn(send);
    const onLog = vi.fn();
    const client = await connect(forward, { onLog });
    const result = await call(client, { headers: { accept: "secret-a\nb" } });
    expect(text(result)).toMatch(/route_denied/);
    expect(text(result)).not.toContain("secret-");
    expect(forward).not.toHaveBeenCalled();
    expect(onLog).toHaveBeenCalledOnce();
    expect(onLog.mock.calls[0]?.[0]).toMatchObject({ status: "route_denied", routeId: "GET /api/orders/:id" });
  });

  it("logs an upstream error status as that number", async () => {
    expect((await logged({}, { path: "/api/orders/Z-404" })).status).toBe(404);
  });

  it("logs a denied call without a route or the path it asked for", async () => {
    expect(await logged({}, { path: "/api/customers/secret" })).toEqual({
      method: "GET",
      status: "route_denied",
      latencyMs: expect.any(Number),
    });
  });

  it("leaves out a method that is not an HTTP method, since the View can send any string", async () => {
    expect(await logged({}, { method: "secret-method" })).not.toHaveProperty("method");
  });

  it.each([
    ["not_allowed", { allow: () => false }, {}],
    ["forward_failed", {}, {}],
    [
      "request_too_large",
      { limits: { requestBytes: 1 } },
      { method: "POST", path: "/api/orders/A-100/refund", body: "{}" },
    ],
    ["response_too_large", { limits: { responseBytes: 1 } }, {}],
    ["timeout", { limits: { timeoutMs: 20 } }, {}],
  ])("logs %s as the status, with the route", async (status, options, args) => {
    const forward: AppHandlers["forward"] =
      status === "forward_failed"
        ? () => {
            throw new Error("secret-error");
          }
        : status === "timeout"
          ? never
          : send;
    const entry = await logged(options, args, forward);
    expect(entry).toMatchObject({ status, routeId: expect.any(String) });
    expect(JSON.stringify(entry)).not.toContain("secret-");
  });

  it.each([
    [
      "throws",
      () => {
        throw new Error("logger down");
      },
    ],
    ["rejects", async () => Promise.reject(new Error("logger down"))],
    ["never settles", never],
  ])("answers the call as usual when onLog %s", async (_, onLog) => {
    const client = await connect(send, { onLog });
    const result = await call(client, {});
    expect(result.structuredContent).toMatchObject({ status: 200 });
  });
});

describe("HEAD", () => {
  it("is carried by a GET route: forward sees HEAD, ctx.send sends HEAD, and no body comes back", async () => {
    let method: string | undefined;
    const client = await connect((req, ctx) => {
      method = req.method;
      return ctx.send(base);
    });
    const result = await call(client, { method: "HEAD" });
    expect(method).toBe("HEAD");
    expect(received.method).toBe("HEAD");
    expect(result.structuredContent).toMatchObject({ status: 200, body: { encoding: "utf8", data: "" } });
  });

  it("returns no body and ignores the cap even when forward answers with one", async () => {
    const client = await connect(() => new Response("x".repeat(100)), { limits: { responseBytes: 10 } });
    const result = await call(client, { method: "HEAD" });
    expect(result.structuredContent).toMatchObject({ status: 200, body: { data: "" } });
  });

  it.each([
    ["on a write-only route", { path: "/api/orders/A-100/refund" }],
    ["with a body", { body: "{}" }],
  ])("is denied %s", async (_, args) => {
    const forward = vi.fn(send);
    const client = await connect(forward);
    const result = await call(client, { method: "HEAD", ...args });
    expect(JSON.stringify(result.content)).toMatch(/route_denied/);
    expect(forward).not.toHaveBeenCalled();
  });
});

describe("binary bodies", () => {
  const bytes = new Uint8Array([0, 255, 254, 137, 80, 78, 71, 13, 10, 128]);
  const base64 = Buffer.from(bytes).toString("base64");
  const write = { method: "POST", path: "/api/orders/A-100/refund" };

  it("returns a body that is not UTF-8 as base64, byte for byte", async () => {
    const client = await connect(() => new Response(bytes));
    const result = await call(client, {});
    expect(result.structuredContent).toMatchObject({ body: { encoding: "base64", data: base64 } });
  });

  it("keeps a byte order mark in a text body", async () => {
    const client = await connect(() => new Response(new Uint8Array([0xef, 0xbb, 0xbf, 0x61])));
    const result = await call(client, {});
    expect(result.structuredContent).toMatchObject({ body: { encoding: "utf8", data: "﻿a" } });
  });

  it("counts the response cap in bytes, not in base64 characters", async () => {
    const client = await connect(() => new Response(bytes), { limits: { responseBytes: bytes.length } });
    expect((await call(client, {})).isError).toBeFalsy();
  });

  it("hands forward a binary request body as bytes, and ctx.send sends them unchanged", async () => {
    let body: unknown;
    let sent: Buffer | undefined;
    const echo = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      sent = Buffer.concat(chunks);
      res.end();
    });
    await new Promise<void>((resolve) => echo.listen(0, "127.0.0.1", resolve));
    const client = await connect((req, ctx) => {
      body = req.body;
      return ctx.send(`http://127.0.0.1:${(echo.address() as AddressInfo).port}`);
    });
    await call(client, { ...write, body: base64, bodyEncoding: "base64" });
    echo.close();
    expect(body).toEqual(bytes);
    expect([...(sent ?? [])]).toEqual([...bytes]);
  });

  it("hands forward a base64 body that is valid UTF-8 as a string", async () => {
    let body: unknown;
    const client = await connect((req) => {
      body = req.body;
      return new Response();
    });
    await call(client, { ...write, body: Buffer.from("né").toString("base64"), bodyEncoding: "base64" });
    expect(body).toBe("né");
  });

  it("counts the request cap in decoded bytes", async () => {
    const client = await connect(() => new Response(), { limits: { requestBytes: bytes.length } });
    expect((await call(client, { ...write, body: base64, bodyEncoding: "base64" })).isError).toBeFalsy();
    const over = Buffer.alloc(bytes.length + 1, 255).toString("base64");
    const result = await call(client, { ...write, body: over, bodyEncoding: "base64" });
    expect(JSON.stringify(result.content)).toMatch(/request_too_large/);
  });

  it.each(["not base64!", "YWJj\n", "YW=j", "YQ", "YR=="])("denies the malformed base64 %j", async (body) => {
    const forward = vi.fn(send);
    const client = await connect(forward);
    const result = await call(client, { ...write, body, bodyEncoding: "base64" });
    expect(JSON.stringify(result.content)).toMatch(/route_denied/);
    expect(forward).not.toHaveBeenCalled();
  });

  it("refuses to send the MCP token inside a binary body", async () => {
    const client = await connect(send, { auth: authInfo });
    const before = hits;
    const body = Buffer.concat([Buffer.from([255, 0]), Buffer.from(token)]).toString("base64");
    const result = await call(client, { ...write, body, bodyEncoding: "base64" });
    expect(JSON.stringify(result.content)).toMatch(/forward_failed/);
    expect(hits).toBe(before);
  });
});

describe("a response the View could not rebuild", () => {
  it("is forward_failed, not a result", async () => {
    const client = await connect(() => Response.error());
    expect(JSON.stringify((await call(client, {})).content)).toMatch(/forward_failed/);
  });
});

describe("cancellation", () => {
  it("aborts ctx.signal and logs the call as cancelled", async () => {
    const entries: { status: unknown }[] = [];
    let started!: (signal: AbortSignal) => void;
    const running = new Promise<AbortSignal>((resolve) => {
      started = resolve;
    });
    const client = await connect(
      (_req, ctx) => {
        started(ctx.signal);
        return new Promise<Response>(() => {});
      },
      { onLog: (entry) => entries.push(entry) },
    );
    const cancel = new AbortController();
    const result = client.callTool(
      { name: "orders__fetch", arguments: { method: "GET", path: "/api/orders/A-100", query: [], headers: {} } },
      { signal: cancel.signal },
    );
    result.catch(() => {});
    const signal = await running;
    cancel.abort();
    await expect(result).rejects.toThrow();
    await expect.poll(() => entries.map((entry) => entry.status)).toEqual(["cancelled"]);
    expect(signal.aborted).toBe(true);
  });
});

describe("sign-in", () => {
  const resourceMetadata = "https://mcp.example.com/.well-known/oauth-protected-resource";
  const needSignIn = () => {
    throw new AuthRequired({ resourceMetadata, description: "Sign in to see your orders." });
  };

  it.each(["getUserId", "allow"] as const)("answers AuthRequired from %s with a challenge", async (hook) => {
    const forward = vi.fn(send);
    const client = await connect(forward, { [hook]: needSignIn });
    const result = await call(client, {});
    expect(result.isError).toBe(true);
    expect(result.content).toEqual([{ type: "text", text: "auth_required: Sign in to see your orders." }]);
    expect(result._meta?.["mcp/www_authenticate"]).toEqual([expect.stringContaining(resourceMetadata)]);
    expect(forward).not.toHaveBeenCalled();
  });

  it("answers AuthRequired from forward with a challenge, and logs it as auth_required", async () => {
    const onLog = vi.fn();
    const client = await connect(needSignIn, { onLog });
    const result = await call(client, {});
    expect(result._meta?.["mcp/www_authenticate"]).toBeDefined();
    expect(onLog.mock.calls[0]?.[0]).toMatchObject({ status: "auth_required", routeId: "GET /api/orders/:id" });
  });

  it("challenges no request that matches no route", async () => {
    const getUserId = vi.fn(needSignIn);
    const client = await connect(send, { getUserId });
    const result = await call(client, { path: "/api/admin" });
    expect(result._meta?.["mcp/www_authenticate"]).toBeUndefined();
    expect(getUserId).not.toHaveBeenCalled();
  });

  it("declares the bridge tool's securitySchemes", async () => {
    const server = new McpServer({ name: "test", version: "0.0.0" });
    registerApps(server, {
      dir,
      apps: { orders: { open, forward: send, securitySchemes: { bridge: [{ type: "oauth2" }] } } },
    });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: "test-client", version: "0.0.0" });
    await client.connect(clientTransport);
    const { tools } = await client.listTools();
    expect(tools.find((tool) => tool.name === "orders__fetch")?._meta?.securitySchemes).toEqual([{ type: "oauth2" }]);
  });
});
