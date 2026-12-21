// Serves the test host page and opens it in Chromium. Like Claude and ChatGPT, the host loads each View from a
// real URL on another origin (localhost, while the host page is on 127.0.0.1), so relative URLs resolve. E2E_BROWSER_CHANNEL (for example
// "msedge") uses an installed browser instead of Playwright's own build.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { type Browser, chromium, type FrameLocator, type Page } from "playwright";
import { build } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { type AppHandlers, type Forward, registerApps } from "../../src/server.js";
import { buildFixture } from "../build-fixture.js";

export type Host = { open(): Promise<Page>; serve(html: string): string; close(): Promise<void> };

export async function startHost(): Promise<Host> {
  const root = fileURLToPath(new URL("./host", import.meta.url));
  const output = await build({
    root,
    configFile: false,
    logLevel: "silent",
    plugins: [viteSingleFile()],
    build: { write: false, rollupOptions: { input: `${root}/index.html` } },
  });
  const chunks = (Array.isArray(output) ? output : [output]).flatMap((o) => ("output" in o ? o.output : []));
  const page = chunks.find((chunk) => chunk.type === "asset" && chunk.fileName.endsWith(".html"));
  if (page?.type !== "asset") throw new Error("the test host did not build");
  const html = String(page.source);

  const views: string[] = [];
  const server = createServer((req, res) => {
    const view = /^\/view\/(\d+)$/.exec(req.url ?? "");
    if (!view) return res.writeHead(200, { "content-type": "text/html" }).end(html);
    const found = views[Number(view[1])];
    if (found === undefined) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": "text/html" }).end(found);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  const url = `http://127.0.0.1:${port}/`;

  const browser: Browser = await chromium.launch({ channel: process.env.E2E_BROWSER_CHANNEL || undefined });
  return {
    async open() {
      const tab = await browser.newPage();
      // Not at the root, as a chat page is not: a srcdoc View inherits this path as its base URL.
      await tab.goto(`${url}chat/abc/`);
      return tab;
    },
    serve(view) {
      views.push(view);
      return `http://localhost:${port}/view/${views.length - 1}`;
    },
    async close() {
      await browser.close();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

/**
 * Builds a fixture, opens its app with the given data, action handlers and forward hook, and returns the
 * host page and the View's frame. With `srcdoc` the View is an `about:srcdoc` document, as in some hosts.
 */
export async function openApp(
  host: Host,
  fixture: string,
  app: string,
  data: Record<string, unknown>,
  actions: AppHandlers["actions"] = {},
  forward?: Forward,
  { srcdoc = false }: { srcdoc?: boolean } = {},
): Promise<{ page: Page; view: FrameLocator }> {
  const dir = await buildFixture(fixture);
  const server = new McpServer({ name: "e2e", version: "0.0.0" });
  registerApps(server, {
    dir,
    apps: { [app]: { open: () => ({ text: `Opened ${app}.`, data }), actions, forward } },
    serverUrl: "https://mcp.test/mcp",
  });
  return openServer(host, server, app, { srcdoc });
}

/** Calls the app's open tool on an already set up server and shows its View in the host. */
export async function openServer(
  host: Host,
  server: McpServer,
  app: string,
  { srcdoc = false }: { srcdoc?: boolean } = {},
): Promise<{ page: Page; view: FrameLocator }> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: "e2e-host", version: "0.0.0" });
  await client.connect(clientSide);

  const result = await client.callTool({ name: app, arguments: {} });
  const { contents } = await client.readResource({ uri: `ui://${app}/view.html` });
  const html = (contents[0] as { text: string }).text;

  const page = await host.open();
  const calls = new Map<number, AbortController>();
  await page.exposeFunction(
    "hostCallTool",
    (params: { name: string; arguments?: Record<string, unknown> }, id: number) => {
      const cancel = new AbortController();
      calls.set(id, cancel);
      // A cancelled call gets no answer the View still listens for.
      return client.callTool(params, { signal: cancel.signal }).catch((error: Error) => ({
        isError: true,
        content: [{ type: "text" as const, text: error.message }],
      }));
    },
  );
  await page.exposeFunction("hostCancelTool", (id: number) => calls.get(id)?.abort());
  const source = srcdoc ? { srcdoc: html } : { src: host.serve(html) };
  await page.evaluate(([view, toolResult]) => window.showApp(view, toolResult), [source, result] as const);
  return { page, view: page.frameLocator("iframe[title=View]") };
}
