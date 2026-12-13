// Serves the test host page and opens it in Chromium. E2E_BROWSER_CHANNEL (for example
// "msedge") uses an installed browser instead of Playwright's own build.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { type Browser, chromium, type Page } from "playwright";
import { build } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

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
