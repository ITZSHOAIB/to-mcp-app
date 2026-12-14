// The bridge: an unchanged component's own fetch and XHR calls go through the host to the server's
// forward hook, which calls the real API, and the answers come back as ordinary responses.
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { Forward } from "../src/server.js";
import { type Host, openApp, startHost } from "./e2e/harness.js";

let host: Host;
let upstream: Server;
let base: string;
const seen: { url?: string; headers: IncomingHttpHeaders }[] = [];

beforeAll(async () => {
  host = await startHost();
  upstream = createServer((req, res) => {
    seen.push({ url: req.url, headers: req.headers });
    const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
      res.writeHead(status, { "content-type": "application/json", ...headers }).end(JSON.stringify(body));
    if (req.url === "/api/orders?status=open") return json(200, ["A-100", "B-200"]);
    if (req.url === "/api/orders/A-100") {
      return json(200, { id: "A-100" }, { etag: '"v1"', "set-cookie": "session=upstream", "x-internal": "secret" });
    }
    json(404, { error: "no such order" });
  });
  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await host?.close();
  await new Promise((resolve) => upstream?.close(resolve));
});

const forward: Forward = (_req, ctx) => ctx.send(base, { headers: { authorization: "Bearer server-token" } });

async function openOrders() {
  seen.length = 0;
  const { view } = await openApp(host, "bridge", "orders", { heading: "Your orders" }, {}, forward);
  await view.getByRole("listitem").first().waitFor({ timeout: 10_000 });
  return view;
}

it("loads the component's list with fetch, sending the server's credentials instead of the component's", async () => {
  const view = await openOrders();
  expect(await view.getByRole("listitem").allTextContents()).toEqual(["A-100", "B-200"]);
  expect(seen[0]?.url).toBe("/api/orders?status=open");
  expect(seen[0]?.headers.authorization).toBe("Bearer server-token");
  expect(seen[0]?.headers.accept).toBe("application/json");
});

it("loads one order with XHR, showing only allowlisted response headers", async () => {
  const view = await openOrders();
  await view.getByRole("button", { name: "Open A-100" }).click();
  const output = view.getByRole("status");
  await expect.poll(() => output.textContent(), { timeout: 10_000 }).toMatch(/^200 \{"id":"A-100"\}/);
  const shown = (await output.textContent()) ?? "";
  expect(shown).toMatch(/etag: "v1"/);
  expect(shown).not.toMatch(/set-cookie|x-internal|session=upstream/i);
});

it("passes an upstream 404 through as a response, not a network error", async () => {
  const view = await openOrders();
  await view.getByRole("button", { name: "Open missing" }).click();
  await expect
    .poll(() => view.getByRole("status").textContent(), { timeout: 10_000 })
    .toMatch(/^404 \{"error":"no such order"\}/);
});

it("fails a request to an undeclared route the way a network error does, without reaching the API", async () => {
  const view = await openOrders();
  await view.getByRole("button", { name: "Load customers" }).click();
  await expect
    .poll(() => view.getByRole("status").textContent(), { timeout: 10_000 })
    .toBe("Customers failed: TypeError: Failed to fetch");
  expect(seen.map((request) => request.url)).not.toContain("/api/customers");
});
