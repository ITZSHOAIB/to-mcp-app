// The open tool through the whole path: app config, build, manifest, registerApps and an MCP client.
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { expect, it } from "vitest";
import { registerApps } from "../src/server.js";
import { buildFixture } from "./build-fixture.js";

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

it("exposes the input schema on the open tool and hands only matching arguments to the handler", async () => {
  const seen: unknown[] = [];
  const client = await serve("input", {
    orders: {
      open: (args) => {
        seen.push(args);
        return { text: "ok", data: { status: String(args.status) } };
      },
    },
  });
  const { tools } = await client.listTools();
  expect(tools[0]?.inputSchema).toMatchObject({
    required: ["status"],
    properties: { status: { enum: ["open", "shipped"] } },
  });

  await client.callTool({ name: "orders", arguments: { status: "open" } });
  expect(seen).toEqual([{ status: "open" }]);

  const refused = await client.callTool({ name: "orders", arguments: { status: "lost" } }).catch((error) => error);
  expect(String(refused?.message ?? JSON.stringify(refused))).toMatch(/status/);
  expect(seen).toHaveLength(1);
});
