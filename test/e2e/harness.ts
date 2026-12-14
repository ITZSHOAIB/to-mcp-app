// Serves the test host page and opens it in Chromium. E2E_BROWSER_CHANNEL (for example
// "msedge") uses an installed browser instead of Playwright's own build.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { type Browser, chromium, type FrameLocator, type Page } from "playwright";
import { build } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { type AppHandlers, registerApps } from "../../src/server.js";
import { buildFixture } from "../build-fixture.js";

export type Host = { open(): Promise<Page>; close(): Promise<void> };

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

  const server = createServer((_req, res) => res.writeHead(200, { "content-type": "text/html" }).end(html));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

  const browser: Browser = await chromium.launch({ channel: process.env.E2E_BROWSER_CHANNEL || undefined });
  return {
    async open() {
      const tab = await browser.newPage();
      await tab.goto(url);
      return tab;
    },
    async close() {
      await browser.close();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

/**
 * Builds a fixture, opens its app with the given data and action handlers, and returns the host page
 * and the View's frame.
 */
export async function openApp(
  host: Host,
  fixture: string,
  app: string,
  data: Record<string, unknown>,
  actions: AppHandlers["actions"] = {},
): Promise<{ page: Page; view: FrameLocator }> {
  const dir = await buildFixture(fixture);
  const server = new McpServer({ name: "e2e", version: "0.0.0" });
  registerApps(server, { dir, apps: { [app]: { open: () => ({ text: `Opened ${app}.`, data }), actions } } });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: "e2e-host", version: "0.0.0" });
  await client.connect(clientSide);

  const result = await client.callTool({ name: app, arguments: {} });
  const { contents } = await client.readResource({ uri: `ui://${app}/view.html` });
  const html = (contents[0] as { text: string }).text;

  const page = await host.open();
  await page.exposeFunction("hostCallTool", (params: { name: string; arguments?: Record<string, unknown> }) =>
    client.callTool(params),
  );
  await page.evaluate(([view, toolResult]) => window.showApp(view, toolResult), [html, result] as const);
  return { page, view: page.frameLocator("iframe[title=View]") };
}
