// The open tool through the whole path: app config, build, manifest, registerApps and an MCP client.
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { expect, it } from "vitest";
import { type AppHandlers, type OpenArgs, registerApps } from "../src/server.js";
import { buildFixture } from "./build-fixture.js";
import type orders from "./fixtures/input/orders.app.js";

async function serve(fixture: string, apps: Parameters<typeof registerApps>[1]["apps"]) {
  const server = new McpServer({ name: "e2e", version: "0.0.0" });
  registerApps(server, { dir: await buildFixture(fixture), apps });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: "e2e-host", version: "0.0.0" });
  await client.connect(clientSide);
  return client;
}

it("registers every app of one build as its own open tool and View", async () => {
  const client = await serve("multi", {
    alpha: { open: () => ({ text: "alpha", data: { n: "a" } }) },
    beta: { open: () => ({ text: "beta", data: { n: "b" } }) },
  });
  const { tools } = await client.listTools();
  expect(tools.map((tool) => tool.name).sort()).toEqual(["alpha", "beta"]);
  expect(tools.map((tool) => tool._meta?.ui)).toEqual(
    expect.arrayContaining([{ resourceUri: "ui://alpha/view.html" }, { resourceUri: "ui://beta/view.html" }]),
  );
  expect((await client.callTool({ name: "beta", arguments: {} })).structuredContent).toEqual({ n: "b" });
});

it("types the open handler's arguments from the app's input schema", () => {
  const handlers: AppHandlers<OpenArgs<typeof orders>> = {
    open: (args) => {
      const status: "open" | "shipped" = args.status;
      // @ts-expect-error the input schema has no such field
      args.nope;
      return { text: status };
    },
  };
  expect(handlers.open).toBeTypeOf("function");
});

it("exposes the input schema on the open tool and hands only matching arguments to the handler", async () => {
  const seen: unknown[] = [];
  const typed: AppHandlers<OpenArgs<typeof orders>> = {
    open: (args) => {
      seen.push(args);
      return { text: "ok", data: { status: args.status } };
    },
  };
  const client = await serve("input", { orders: typed });
  const { tools } = await client.listTools();
  expect(tools[0]?.inputSchema).toMatchObject({
    required: ["status"],
    properties: { status: { enum: ["open", "shipped"] } },
  });

  await client.callTool({ name: "orders", arguments: { status: "open" } });
  expect(seen).toEqual([{ status: "open" }]);

  // Keys the schema does not list never reach the handler, which OpenArgs says do not exist.
  await client.callTool({ name: "orders", arguments: { status: "shipped", extra: "x" } });
  expect(seen.at(-1)).toEqual({ status: "shipped" });
  seen.pop();

  const refused = await client.callTool({ name: "orders", arguments: { status: "lost" } }).catch((error) => error);
  expect(String(refused?.message ?? JSON.stringify(refused))).toMatch(/status/);
  expect(seen).toHaveLength(1);
});

it("drops unlisted keys inside plain objects and arrays, keeps catchall keys, and passes unions through", async () => {
  const seen: Record<string, unknown>[] = [];
  const record: AppHandlers = {
    open: (args) => {
      seen.push(args);
      return { text: "ok" };
    },
  };
  const client = await serve("input-shapes", { nested: record, loose: record, nullable: record });

  await client.callTool({
    name: "nested",
    arguments: { filter: { status: "open", extra: 1 }, tags: [{ id: "a", extra: 2 }], top: 3 },
  });
  expect(seen.pop()).toEqual({ filter: { status: "open" }, tags: [{ id: "a" }] });

  await client.callTool({ name: "loose", arguments: { a: "x", b: "y" } });
  expect(seen.pop()).toEqual({ a: "x", b: "y" });

  // The documented limit: a nullable object is a union in JSON Schema, and keys inside a union pass through.
  await client.callTool({ name: "nullable", arguments: { filter: { status: "open", extra: 1 } } });
  expect(seen.pop()).toEqual({ filter: { status: "open", extra: 1 } });
});
