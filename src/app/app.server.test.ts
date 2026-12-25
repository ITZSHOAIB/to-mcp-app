import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { sandboxOrigins } from "../direct/direct.server.js";
import { AuthRequired } from "../sign-in/sign-in.server.js";
import { type AppHandlers, type RegisterAppsOptions, registerApps } from "./app.server.js";

let dir: string;
const html = "<!doctype html><title>greeting</title>";

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "to-mcp-app-"));
  await writeFile(join(dir, "greeting.html"), html);
  await writeFile(
    join(dir, "manifest.json"),
    JSON.stringify({
      version: 4,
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
          routes: [],
        },
      ],
    }),
  );
});

async function connect(apps: Record<string, AppHandlers>, hooks: Pick<RegisterAppsOptions, "getUserId"> = {}) {
  const server = new McpServer({ name: "test", version: "0.0.0" });
  registerApps(server, { dir, apps, ...hooks });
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
          version: 4,
          apps: [{ name: "greeting", description, html: "greeting.html", inputSchema: {}, actions: [], routes: [] }],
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

  it("hands an action handler only the keys its input schema lists", async () => {
    const seen: unknown[] = [];
    const client = await connect({
      greeting: {
        open,
        actions: {
          onRename: async (args) => {
            seen.push(args);
            return {};
          },
        },
      },
    });
    await client.callTool({ name: "greeting__onRename", arguments: { name: "Grace", admin: true } });
    expect(seen).toEqual([{ name: "Grace" }]);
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
        version: 4,
        apps: [
          {
            name: "greeting",
            description: "x",
            html: "greeting.html",
            inputSchema: {},
            actions: [{ prop: "constructor", tool: "greeting__constructor", inputSchema: { type: "object" } }],
            routes: [],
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

describe("getUserId", () => {
  it("gives the open and action handlers the user it names", async () => {
    const users: (string | undefined)[] = [];
    const client = await connect(
      {
        greeting: {
          open: (_args, ctx) => {
            users.push(ctx.userId);
            return { text: "Hi." };
          },
          actions: {
            onRename: (_args, ctx) => {
              users.push(ctx.userId);
              return {};
            },
          },
        },
      },
      { getUserId: () => "user-7" },
    );
    await client.callTool({ name: "greeting", arguments: {} });
    await client.callTool({ name: "greeting__onRename", arguments: { name: "Bo" } });
    expect(users).toEqual(["user-7", "user-7"]);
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
  ])("refuses the open tool and the actions without calling a handler when it gives %s", async (_, getUserId) => {
    let called = 0;
    const client = await connect(
      {
        greeting: {
          open: () => {
            called++;
            return { text: "Hi." };
          },
          actions: {
            onRename: () => {
              called++;
              return {};
            },
          },
        },
      },
      { getUserId },
    );
    for (const [name, args] of [
      ["greeting", {}],
      ["greeting__onRename", { name: "Bo" }],
    ] as const) {
      const result = await client.callTool({ name, arguments: args });
      expect(result.isError, name).toBe(true);
      expect(JSON.stringify(result.content)).not.toMatch(/jwt expired/);
    }
    expect(called).toBe(0);
  });

  it("leaves the user undefined when registerApps has no getUserId", async () => {
    let user: string | undefined = "unset";
    const client = await connect({
      greeting: {
        open: (_args, ctx) => {
          user = ctx.userId;
          return { text: "Hi." };
        },
        actions: { onRename: () => ({}) },
      },
    });
    await client.callTool({ name: "greeting", arguments: {} });
    expect(user).toBeUndefined();
  });
});

describe("direct fetch", () => {
  const serverUrl = "https://example.com/mcp";
  const build = async (direct?: string[]) => {
    const out = await mkdtemp(join(tmpdir(), "to-mcp-app-direct-"));
    await writeFile(join(out, "greeting.html"), html);
    const app = { name: "greeting", description: "Greet.", html: "greeting.html", inputSchema: {}, actions: [] };
    await writeFile(
      join(out, "manifest.json"),
      JSON.stringify({ version: 4, apps: [{ ...app, routes: [], ...(direct ? { direct } : {}) }] }),
    );
    return out;
  };
  const read = async (options: Omit<RegisterAppsOptions, "apps">) => {
    const server = new McpServer({ name: "test", version: "0.0.0" });
    registerApps(server, { apps: { greeting: noActions }, ...options });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: "test-client", version: "0.0.0" });
    await client.connect(clientTransport);
    const { contents } = await client.readResource({ uri: "ui://greeting/view.html" });
    return contents[0]?._meta;
  };

  it("adds the app's direct origins to the View's CSP and sets Claude's stable domain", async () => {
    const meta = await read({ dir: await build(["https://cdn.example.com"]), serverUrl });
    expect(meta).toEqual({
      ui: {
        csp: { connectDomains: ["https://cdn.example.com"] },
        domain: "c3d80a4ed901ee05b21755a88273b4a4.claudemcpcontent.com",
      },
    });
  });

  it("is off by default: no connectDomains and no domain, with or without a serverUrl", async () => {
    expect(await read({ dir: await build() })).toEqual({ ui: { csp: {} } });
    expect(await read({ dir: await build(), serverUrl })).toEqual({ ui: { csp: {} } });
  });

  it("needs the server's URL to compute the sandbox origins", async () => {
    const dir = await build(["https://cdn.example.com"]);
    const server = new McpServer({ name: "test", version: "0.0.0" });
    expect(() => registerApps(server, { dir, apps: { greeting: noActions } })).toThrow(/"greeting".*serverUrl/);
  });

  it.each([
    "example.com/mcp",
    "ftp://example.com/mcp",
    "https://user:pw@example.com/mcp",
    "https://example.com/mcp\n",
    " https://example.com/mcp",
  ])("refuses the serverUrl %j", async (bad) => {
    const dir = await build(["https://cdn.example.com"]);
    const server = new McpServer({ name: "test", version: "0.0.0" });
    expect(() => registerApps(server, { dir, apps: { greeting: noActions }, serverUrl: bad })).toThrow(/serverUrl/);
  });

  it("prints both hosts' exact origins once per process, to stderr", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const dir = await build(["https://cdn.example.com"]);
    const url = "https://printed.example.com/mcp?key=s3cret";
    await read({ dir, serverUrl: url });
    await read({ dir, serverUrl: url });
    const printed = warn.mock.calls.map((args) => args.join(" ")).filter((line) => line.includes("printed"));
    warn.mockRestore();
    const { claude, chatgpt } = sandboxOrigins(url);
    expect(printed).toHaveLength(1);
    expect(printed[0]).toContain(claude);
    expect(printed[0]).toContain(chatgpt);
    expect(printed[0]).toContain("https://cdn.example.com");
    expect(printed[0]).not.toContain("s3cret"); // a query can hold a key
  });

  it("prints the URL as given, without adding the slash URL parsing would", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await read({ dir: await build(["https://cdn.example.com"]), serverUrl: "https://bare.example.com" });
    const printed = warn.mock.calls.map((args) => args.join(" "));
    warn.mockRestore();
    expect(printed.join("\n")).toContain("Views of https://bare.example.com fetch");
  });
});

describe("sign-in", () => {
  const resourceMetadata = "https://mcp.example.com/.well-known/oauth-protected-resource";
  const needSignIn = () => {
    throw new AuthRequired({ resourceMetadata, description: "Sign in to see your orders." });
  };
  const challenge = `Bearer resource_metadata="${resourceMetadata}", error="invalid_token", error_description="Sign in to see your orders."`;
  const asksForSignIn = {
    isError: true,
    content: [{ type: "text", text: "Sign in to see your orders." }],
    _meta: { "mcp/www_authenticate": [challenge] },
  };

  it("declares each tool's securitySchemes, and none where none are given", async () => {
    const client = await connect({
      greeting: {
        ...greeting,
        securitySchemes: { open: [{ type: "noauth" }, { type: "oauth2", scopes: ["greet"] }] },
      },
    });
    const { tools } = await client.listTools();
    const meta = (name: string) => tools.find((tool) => tool.name === name)?._meta;
    expect(meta("greeting")?.securitySchemes).toEqual([{ type: "noauth" }, { type: "oauth2", scopes: ["greet"] }]);
    expect(meta("greeting")?.ui).toEqual({ resourceUri: "ui://greeting/view.html" });
    expect(meta("greeting__onRename")).not.toHaveProperty("securitySchemes");
  });

  it("declares an action's securitySchemes on its tool", async () => {
    const client = await connect({
      greeting: { ...greeting, securitySchemes: { actions: { onRename: [{ type: "oauth2" }] } } },
    });
    const { tools } = await client.listTools();
    expect(tools.find((tool) => tool.name === "greeting__onRename")?._meta?.securitySchemes).toEqual([
      { type: "oauth2" },
    ]);
  });

  it.each([
    ["an action the app does not have", { actions: { onDelete: [{ type: "oauth2" }] } }, /onDelete/],
    ["the bridge tool of an app without routes", { bridge: [{ type: "oauth2" }] }, /no routes/],
    ["an empty list", { open: [] }, /empty/],
  ])("refuses securitySchemes for %s", async (_, securitySchemes, message) => {
    await expect(connect({ greeting: { ...greeting, securitySchemes: securitySchemes as never } })).rejects.toThrow(
      message,
    );
  });

  it("turns AuthRequired from the open handler into a sign-in challenge", async () => {
    const client = await connect({ greeting: { ...greeting, open: needSignIn } });
    expect(await client.callTool({ name: "greeting", arguments: {} })).toMatchObject(asksForSignIn);
  });

  it("does the same from an action handler and from getUserId", async () => {
    const byAction = await connect({ greeting: { open, actions: { onRename: needSignIn } } });
    expect(await byAction.callTool({ name: "greeting__onRename", arguments: { name: "Bo" } })).toMatchObject(
      asksForSignIn,
    );
    const run = vi.fn(open);
    const byHook = await connect({ greeting: { ...greeting, open: run } }, { getUserId: needSignIn });
    expect(await byHook.callTool({ name: "greeting", arguments: {} })).toMatchObject(asksForSignIn);
    expect(run).not.toHaveBeenCalled();
  });

  it("builds a challenge for missing scopes", () => {
    const error = new AuthRequired({
      resourceMetadata,
      description: "Refunds need more access.",
      error: "insufficient_scope",
      scope: "orders:refund",
    });
    expect(error.challenge).toBe(
      `Bearer resource_metadata="${resourceMetadata}", error="insufficient_scope", error_description="Refunds need more access.", scope="orders:refund"`,
    );
  });

  it("keeps a quote, backslash or line break in a description from breaking out of the challenge", () => {
    const description = 'Sign in to "Shop"\\\r\nerror="x"';
    const error = new AuthRequired({ resourceMetadata, description });
    expect(error.message).toBe(description);
    expect(error.challenge).toContain(`error_description="Sign in to 'Shop'   error='x'"`);
  });

  it.each(['say "hi"', "back\\slash", "two\r\nlines"])("refuses %j as a scope or a metadata URL", (value) => {
    expect(() => new AuthRequired({ resourceMetadata, description: "x", scope: value })).toThrow(/challenge/);
    expect(() => new AuthRequired({ resourceMetadata: value, description: "x" })).toThrow(/challenge/);
  });
});
