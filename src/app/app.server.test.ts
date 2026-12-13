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
      version: 2,
      apps: [
        {
          name: "greeting",
          description: "Greet the user.",
          html: "greeting.html",
          inputSchema: { type: "object", properties: {} },
          actions: [
            {
              prop: "onRename",
              tool: "greeting__onRename",
              inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
            },
          ],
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

const open: AppHandlers["open"] = async () => ({ text: "Greeted Ada.", data: { name: "Ada" } });
const greeting: AppHandlers = { open, actions: { onRename: async ({ name }) => ({ data: { name } }) } };
const noActions: AppHandlers = { open };

describe("registerApps", () => {
  it("registers each app's open tool with its description, input schema and View", async () => {
    const client = await connect({ greeting });
    const { tools } = await client.listTools();
    const tool = tools.find((t) => t.name === "greeting");
    expect(tool?.description).toBe("Greet the user.");
    expect(tool?.inputSchema).toMatchObject({ type: "object" });
    expect(tool?._meta).toMatchObject({ ui: { resourceUri: "ui://greeting/view.html" } });
  });

  it("exposes the open tool's input schema and refuses arguments that do not match it", async () => {
    const withInput = await mkdtemp(join(tmpdir(), "to-mcp-app-input-"));
    await writeFile(join(withInput, "greeting.html"), html);
    await writeFile(
      join(withInput, "manifest.json"),
      JSON.stringify({
        version: 2,
        apps: [
          {
            name: "greeting",
            description: "Greet.",
            html: "greeting.html",
            inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
            actions: [],
          },
        ],
      }),
    );
    const server = new McpServer({ name: "test", version: "0.0.0" });
    registerApps(server, { dir: withInput, apps: { greeting: noActions } });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: "test-client", version: "0.0.0" });
    await client.connect(clientTransport);

    const { tools } = await client.listTools();
    expect(tools[0]?.inputSchema).toMatchObject({ required: ["name"] });
    const result = await client.callTool({ name: "greeting", arguments: { name: 42 } }).catch((e) => e);
    expect(result instanceof Error || result.isError).toBe(true);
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

  it("serves a rebuild of the same folder without a restart", async () => {
    const rebuilt = await mkdtemp(join(tmpdir(), "to-mcp-app-rebuild-"));
    const writeBuild = async (description: string, view: string) => {
      await writeFile(join(rebuilt, "greeting.html"), view);
      await writeFile(
        join(rebuilt, "manifest.json"),
        JSON.stringify({
          version: 2,
          apps: [{ name: "greeting", description, html: "greeting.html", inputSchema: {}, actions: [] }],
        }),
      );
    };
    const serve = async () => {
      const server = new McpServer({ name: "test", version: "0.0.0" });
      registerApps(server, { dir: rebuilt, apps: { greeting: noActions } });
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      await server.connect(serverTransport);
      const client = new Client({ name: "test-client", version: "0.0.0" });
      await client.connect(clientTransport);
      const { tools } = await client.listTools();
      const { contents } = await client.readResource({ uri: "ui://greeting/view.html" });
      return { description: tools[0]?.description, html: (contents[0] as { text: string }).text };
    };

    await writeBuild("First build.", "<p>first</p>");
    expect(await serve()).toEqual({ description: "First build.", html: "<p>first</p>" });
    await writeBuild("Second build.", "<p>second</p>");
    expect(await serve()).toEqual({ description: "Second build.", html: "<p>second</p>" });
  });

  it("registers each tool action as an app-only tool named <app>__<prop>", async () => {
    const client = await connect({ greeting });
    const { tools } = await client.listTools();
    const tool = tools.find((t) => t.name === "greeting__onRename");
    expect(tool?._meta).toMatchObject({ ui: { visibility: ["app"] } });
  });

  it("returns the action handler's data to the View", async () => {
    const client = await connect({ greeting });
    const result = await client.callTool({ name: "greeting__onRename", arguments: { name: "Grace" } });
    expect(result.structuredContent).toEqual({ name: "Grace" });
  });

  it("refuses arguments that do not match the action's input schema, without running the handler", async () => {
    let ran = false;
    const client = await connect({
      greeting: {
        open,
        actions: {
          onRename: async () => {
            ran = true;
            return {};
          },
        },
      },
    });
    const result = await client.callTool({ name: "greeting__onRename", arguments: { name: 42 } }).catch((e) => e);
    expect(result instanceof Error || result.isError).toBe(true);
    expect(ran).toBe(false);
  });

  it("runs the handler on every call, with the caller's auth, because app-only visibility is not access control", async () => {
    const seen: unknown[] = [];
    const guarded: AppHandlers = {
      open,
      actions: {
        onRename: async (_args, ctx) => {
          seen.push(ctx.authInfo);
          throw new Error("forbidden");
        },
      },
    };
    const client = await connect({ greeting: guarded });
    const result = await client.callTool({ name: "greeting__onRename", arguments: { name: "x" } });
    expect(result.isError).toBe(true);
    expect(seen).toHaveLength(1);
  });

  it("fails when a manifest action has no handler", () => {
    const server = new McpServer({ name: "test", version: "0.0.0" });
    expect(() => registerApps(server, { dir, apps: { greeting: noActions } })).toThrow(/"onRename".*no action handler/);
  });

  it("fails when a handler is missing for an action named like an Object.prototype member", async () => {
    const proto = await mkdtemp(join(tmpdir(), "to-mcp-app-proto-"));
    await writeFile(join(proto, "greeting.html"), html);
    await writeFile(
      join(proto, "manifest.json"),
      JSON.stringify({
        version: 2,
        apps: [
          {
            name: "greeting",
            description: "x",
            html: "greeting.html",
            inputSchema: {},
            actions: [{ prop: "constructor", tool: "greeting__constructor", inputSchema: { type: "object" } }],
          },
        ],
      }),
    );
    const server = new McpServer({ name: "test", version: "0.0.0" });
    expect(() => registerApps(server, { dir: proto, apps: { greeting: noActions } })).toThrow(
      /"constructor".*no action handler/,
    );
  });

  it("fails when an action handler is not in the manifest", () => {
    const server = new McpServer({ name: "test", version: "0.0.0" });
    const extra: AppHandlers = { open, actions: { onRename: async () => ({}), onDelete: async () => ({}) } };
    expect(() => registerApps(server, { dir, apps: { greeting: extra } })).toThrow(/"onDelete".*not in/);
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
