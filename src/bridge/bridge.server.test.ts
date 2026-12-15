// The bridge tool, called the way any MCP client could call it: every call is checked on the server.
import { mkdtemp, writeFile } from "node:fs/promises";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { type AuthInfo, InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { type AppHandlers, type RegisterAppsOptions, registerApps } from "../app/app.server.js";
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
      version: 3,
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

afterAll(() => new Promise((resolve) => upstream.close(resolve)));

const open: AppHandlers["open"] = () => ({ text: "Opened." });

type Hooks = Pick<RegisterAppsOptions, "getUserId" | "allow">;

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
        version: 3,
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
