// The bridge tool, called the way any MCP client could call it: every call is checked on the server.
import { mkdtemp, writeFile } from "node:fs/promises";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { type AppHandlers, registerApps } from "../app/app.server.js";
import type { BridgeRoute } from "./bridge.contract.js";

let dir: string;
let upstream: Server;
let base: string;
let received: { method?: string; url?: string; headers?: IncomingHttpHeaders; body?: string } = {};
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
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    received = { method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString() };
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

async function connect(forward: AppHandlers["forward"], { dir: appDir = dir }: { dir?: string } = {}) {
  const server = new McpServer({ name: "test", version: "0.0.0" });
  registerApps(server, { dir: appDir, apps: { orders: { open, forward } } });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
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
