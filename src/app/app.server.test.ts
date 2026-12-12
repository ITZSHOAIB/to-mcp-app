import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { beforeAll, describe, expect, it } from "vitest";
import { type AppHandlers, registerApps } from "./app.server.js";

let dir: string;
const html = "<!doctype html><title>greeting</title>";

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "to-mcp-app-"));
  await writeFile(join(dir, "greeting.html"), html);
  await writeFile(
    join(dir, "manifest.json"),
    JSON.stringify({
      version: 1,
      apps: [
        {
          name: "greeting",
          description: "Greet the user.",
          html: "greeting.html",
          inputSchema: { type: "object", properties: {} },
        },
      ],
    }),
  );
});

async function connect(apps: Record<string, AppHandlers>) {
  const server = new McpServer({ name: "test", version: "0.0.0" });
  registerApps(server, { dir, apps });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "test-client", version: "0.0.0" });
  await client.connect(clientTransport);
  return client;
}

const greeting: AppHandlers = { open: async () => ({ text: "Greeted Ada.", data: { name: "Ada" } }) };

describe("registerApps", () => {
  it("registers each app's open tool with its description, input schema and View", async () => {
    const client = await connect({ greeting });
    const { tools } = await client.listTools();
    const tool = tools.find((t) => t.name === "greeting");
    expect(tool?.description).toBe("Greet the user.");
    expect(tool?.inputSchema).toMatchObject({ type: "object" });
    expect(tool?._meta).toMatchObject({ ui: { resourceUri: "ui://greeting/view.html" } });
  });

  it("serves the View from the build folder as an MCP App resource", async () => {
    const client = await connect({ greeting });
    const { contents } = await client.readResource({ uri: "ui://greeting/view.html" });
    expect(contents[0]).toMatchObject({ mimeType: "text/html;profile=mcp-app", text: html });
  });

  it("returns the open handler's text to the model and its data to the View", async () => {
    const client = await connect({ greeting });
    const result = await client.callTool({ name: "greeting", arguments: {} });
    expect(result.content).toEqual([{ type: "text", text: "Greeted Ada." }]);
    expect(result.structuredContent).toEqual({ name: "Ada" });
  });

  it("fails when the manifest has an app with no handler", () => {
    const server = new McpServer({ name: "test", version: "0.0.0" });
    expect(() => registerApps(server, { dir, apps: {} })).toThrow(/"greeting".*no handler/);
  });

  it("fails when a handler names an app the manifest does not have", () => {
    const server = new McpServer({ name: "test", version: "0.0.0" });
    expect(() => registerApps(server, { dir, apps: { greeting, orders: greeting } })).toThrow(/"orders".*not in/);
  });

  it("fails clearly when the build folder has no manifest", () => {
    const server = new McpServer({ name: "test", version: "0.0.0" });
    expect(() => registerApps(server, { dir: join(dir, "missing"), apps: {} })).toThrow(/manifest\.json.*build/);
  });
});
