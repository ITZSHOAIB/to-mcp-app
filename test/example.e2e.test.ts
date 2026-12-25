// The shadcn example, built and served with its own files, as a user would run it: an unchanged
// component with a router, context, a read route, a write route and a message action, in the fake host.
import { execFile, spawn } from "node:child_process";
import { createServer, request } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import type { FrameLocator } from "playwright";
import { afterAll, beforeAll, expect, it } from "vitest";
import { type Host, openServer, startHost } from "./e2e/harness.js";
import { HOST_COLORS } from "./e2e/host/colors.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const run = promisify(execFile);
const bin = (name: string) => `${root}node_modules/.bin/${name}`;

let host: Host;
let example: typeof import("../examples/shadcn/server.js");
let api: Awaited<ReturnType<typeof example.startApi>>;

beforeAll(async () => {
  // The example imports the package by name, so it runs against the built package.
  await run(bin("tsc"), ["-p", "tsconfig.build.json"], { cwd: root });
  await run(bin("vite"), ["build", "--config", "examples/shadcn/vite.mcp.config.ts"], { cwd: root });
  example = await import("../examples/shadcn/server.js");
  host = await startHost();
});

afterAll(() => host?.close());

async function openOrders() {
  await api?.close();
  api = await example.startApi();
  const opened = await openServer(host, example.createServer(api.url), "orders");
  await opened.view.getByRole("link", { name: /A-100/ }).waitFor({ timeout: 10_000 });
  return opened;
}

afterAll(() => api?.close());

/** Opens the app with a stand-in between the server and the API that can be told to fail requests. */
async function openThroughFaults(fails: (method: string, posts: string[]) => boolean, { applied = false } = {}) {
  await api?.close();
  api = await example.startApi();
  const posts: string[] = [];
  const faults = createServer(async (req, res) => {
    const method = req.method ?? "GET";
    const failing = fails(method, posts);
    if (method === "POST") posts.push(req.url ?? "");
    if (failing && !applied) return res.writeHead(503).end();
    const answer = await fetch(api.url + req.url, { method });
    if (failing) return res.writeHead(503).end();
    res.writeHead(answer.status, { "content-type": "application/json" }).end(await answer.text());
  });
  await new Promise<void>((resolve) => faults.listen(0, "127.0.0.1", resolve));
  stops.push(() => faults.close());
  const url = `http://127.0.0.1:${(faults.address() as AddressInfo).port}`;
  const opened = await openServer(host, example.createServer(url), "orders");
  await opened.view.getByRole("link", { name: /A-100/ }).click();
  await opened.view.getByRole("heading", { name: "Keyboard" }).waitFor({ timeout: 10_000 });
  return { ...opened, posts };
}

const stops: (() => void)[] = [];
afterAll(() => {
  for (const stop of stops) stop();
});

const focused = (view: FrameLocator) => view.locator(":focus").textContent();

const rows = (view: FrameLocator) => view.getByRole("listitem").allTextContents();

it("loads the orders through the read route, formatted by the wrapper's providers", async () => {
  const { view } = await openOrders();
  expect(await rows(view)).toEqual([
    expect.stringMatching(/Keyboard.*A-100.*€42\.00.*Paid/),
    expect.stringMatching(/Monitor.*B-200.*Paid/),
  ]);
  await view.getByText("2 orders").waitFor();
});

it("refunds an order through the write route, only after the user confirms", async () => {
  const { view } = await openOrders();
  await view.getByRole("link", { name: /A-100/ }).click();
  await view.getByRole("heading", { name: "Keyboard" }).waitFor({ timeout: 10_000 });
  await view.getByRole("button", { name: "Refund order" }).click();
  await view.getByRole("button", { name: "Cancel" }).click();
  expect(await view.getByText("Paid", { exact: true }).count()).toBe(1);
  await view.getByRole("button", { name: "Refund order" }).click();
  await view.getByRole("button", { name: "Confirm refund" }).click();
  await view.getByText("Refunded", { exact: true }).waitFor({ timeout: 10_000 });
  expect(await view.getByRole("button", { name: "Refund order" }).count()).toBe(0);
  await view.getByRole("link", { name: "All orders" }).click();
  await expect
    .poll(() => rows(view), { timeout: 10_000 })
    .toEqual([expect.stringMatching(/A-100.*Refunded/), expect.stringMatching(/B-200.*Paid/)]);
});

it("sends nothing on Cancel, and drops the error of a refund that failed", async () => {
  const { view, posts } = await openThroughFaults((method) => method === "POST");
  await view.getByRole("button", { name: "Refund order" }).click();
  await view.getByRole("button", { name: "Cancel" }).click();
  expect(posts).toEqual([]);
  await view.getByRole("button", { name: "Refund order" }).click();
  await view.getByRole("button", { name: "Confirm refund" }).click();
  await view.getByRole("alert").waitFor({ timeout: 10_000 });
  await view.getByRole("button", { name: "Cancel" }).click();
  expect(await view.getByRole("alert").count()).toBe(0);
});

it("shows a refund that went through even when the order cannot be read back", async () => {
  const { view, posts } = await openThroughFaults((method, sent) => method === "GET" && sent.length > 0);
  await view.getByRole("button", { name: "Refund order" }).click();
  await view.getByRole("button", { name: "Confirm refund" }).click();
  await view.getByText("Refunded", { exact: true }).waitFor({ timeout: 10_000 });
  expect(await view.getByRole("button", { name: "Confirm refund" }).count()).toBe(0);
  expect(posts).toHaveLength(1);
});

it("tells the model an order is refunded once it is", async () => {
  const { page, view } = await openOrders();
  await view.getByRole("link", { name: /A-100/ }).click();
  await view.getByRole("button", { name: "Refund order" }).click();
  await view.getByRole("button", { name: "Confirm refund" }).click();
  await view.getByText("was refunded").waitFor({ timeout: 10_000 });
  await view.getByRole("button", { name: "Ask about this order" }).click();
  await expect
    .poll(() => page.evaluate(() => window.conversation[0]?.text), { timeout: 10_000 })
    .toMatch(/A-100.*refunded/);
});

it("reads the order again when a refund's answer is lost, and shows what happened", async () => {
  const { view } = await openThroughFaults((method) => method === "POST", { applied: true });
  await view.getByRole("button", { name: "Refund order" }).press("Enter");
  await view.getByRole("button", { name: "Confirm refund" }).press("Enter");
  await view.getByText("Refunded", { exact: true }).waitFor({ timeout: 10_000 });
  expect(await view.getByRole("button", { name: "Confirm refund" }).count()).toBe(0);
  expect(await view.getByRole("alert").count()).toBe(0);
  await expect.poll(() => focused(view), { timeout: 10_000 }).toBe("€42.00 was refunded to the customer.");
});

it("offers nothing on an order it cannot read again after a refund's answer is lost", async () => {
  const { view } = await openThroughFaults((method, sent) => method === "POST" || sent.length > 0, { applied: true });
  await view.getByRole("button", { name: "Refund order" }).press("Enter");
  await view.getByRole("button", { name: "Confirm refund" }).press("Enter");
  await view.getByText("may be out of date").waitFor({ timeout: 20_000 });
  for (const name of ["Confirm refund", "Refund order", "Ask about this order"]) {
    expect(await view.getByRole("button", { name }).count()).toBe(0);
  }
  await expect.poll(() => focused(view), { timeout: 10_000 }).toBe("Try again");
});

it("says the list may be out of date when it cannot be reloaded, still showing the refund", async () => {
  const { view } = await openThroughFaults((method, sent) => method === "GET" && sent.length > 0);
  await view.getByRole("button", { name: "Refund order" }).click();
  await view.getByRole("button", { name: "Confirm refund" }).click();
  await view.getByText("was refunded").waitFor({ timeout: 10_000 });
  await view.getByRole("link", { name: "All orders" }).click();
  await view.getByRole("alert").getByText("may be out of date").waitFor({ timeout: 20_000 });
  expect(await rows(view)).toEqual([expect.stringMatching(/A-100.*Refunded/), expect.stringMatching(/B-200.*Paid/)]);
});

it("says so when there are no orders", async () => {
  await api?.close();
  api = await example.startApi(0, []);
  const { view } = await openServer(host, example.createServer(api.url), "orders");
  await view.getByText("No orders yet.").waitFor({ timeout: 10_000 });
});

it("moves focus to the order once Try again has read it", async () => {
  let failing = false;
  const { view } = await openThroughFaults((method) => method === "GET" && failing);
  await view.getByRole("link", { name: "All orders" }).click();
  failing = true;
  await view.getByRole("link", { name: /A-100/ }).press("Enter");
  await view.getByText("may be out of date").waitFor({ timeout: 20_000 });
  failing = false;
  await view.getByRole("button", { name: "Try again" }).press("Enter");
  await expect.poll(() => focused(view), { timeout: 10_000 }).toBe("Keyboard");
});

it("keeps keyboard focus on what the user just opened or did", async () => {
  const { view } = await openOrders();
  await view.getByRole("link", { name: /A-100/ }).press("Enter");
  await expect.poll(() => focused(view), { timeout: 10_000 }).toBe("Keyboard");
  await view.getByRole("button", { name: "Refund order" }).press("Enter");
  await view.getByRole("button", { name: "Confirm refund" }).press("Enter");
  await expect.poll(() => focused(view), { timeout: 10_000 }).toBe("€42.00 was refunded to the customer.");
  await view.getByRole("link", { name: "All orders" }).press("Enter");
  await expect.poll(() => focused(view), { timeout: 10_000 }).toContain("A-100");
});

it("says so when an order cannot be loaded, and loads it on a second try", async () => {
  const { view } = await openOrders();
  const port = Number(new URL(api.url).port);
  await api.close();
  await view.getByRole("link", { name: /A-100/ }).click();
  await view.getByRole("alert").waitFor({ timeout: 20_000 });
  api = await example.startApi(port);
  await view.getByRole("button", { name: "Try again" }).click();
  await view.getByRole("heading", { name: "Keyboard" }).waitFor({ timeout: 10_000 });
});

it("asks the model about an order, telling it what the View shows first", async () => {
  const { page, view } = await openOrders();
  await view.getByRole("link", { name: /B-200/ }).click();
  await view.getByRole("button", { name: "Ask about this order" }).click();
  await expect
    .poll(() => page.evaluate(() => window.conversation), { timeout: 10_000 })
    .toEqual([
      { kind: "context", text: expect.stringMatching(/B-200.*Monitor.*180.*paid/) },
      { kind: "message", text: expect.stringContaining("B-200") },
    ]);
});

it("paints shadcn surfaces with the host's light and dark theme", async () => {
  const { page, view } = await openOrders();
  const card = view.locator("[data-slot=card]").first();
  const colors = () =>
    card.evaluate((el) => ({ background: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color }));
  const host = (theme: "light" | "dark") => ({
    background: HOST_COLORS[theme].background,
    color: HOST_COLORS[theme].text,
  });
  await expect.poll(colors).toEqual(host("light"));
  await page.evaluate(() => window.setHostTheme("dark"));
  await expect.poll(colors).toEqual(host("dark"));
});

it("runs as a real server that lists its tools over HTTP", async () => {
  const server = spawn(process.execPath, ["examples/shadcn/server.ts"], {
    cwd: root,
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    const url = await new Promise<string>((resolve, reject) => {
      server.stdout.on("data", (chunk) => {
        const found = /http:\S+\/mcp/.exec(String(chunk));
        if (found) resolve(found[0]);
      });
      server.on("exit", (code) => reject(new Error(`the server exited with ${code}`)));
    });
    const client = new Client({ name: "e2e", version: "0.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(url)));
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(["orders", "orders__fetch"]);
    await client.close();
    // The server answers only callers it knows by Host and Origin.
    const status = (headers: Record<string, string>) =>
      new Promise((resolve, reject) => {
        request(url, { method: "POST", headers }, (res) => resolve(res.statusCode))
          .on("error", reject)
          .end();
      });
    expect(await status({ host: "evil.test" })).toBe(403);
    expect(await status({ origin: "http://evil.test" })).toBe(403);
  } finally {
    server.kill();
  }
});

it("goes full screen and back through the host", async () => {
  const { page, view } = await openOrders();
  const requests = () => page.evaluate(() => window.requests);
  await view.getByRole("button", { name: "Full screen", exact: true }).click();
  await view.getByRole("button", { name: "Exit full screen" }).click();
  await view.getByRole("button", { name: "Full screen", exact: true }).waitFor({ timeout: 10_000 });
  await expect.poll(requests).toEqual(["display fullscreen", "display inline"]);
});

it("shows its own message, and only that one, when asking about an order fails", async () => {
  const { page, view } = await openOrders();
  await page.evaluate(() => {
    window.failContext = true;
  });
  await view.getByRole("link", { name: /A-100/ }).click();
  await view.getByRole("button", { name: "Ask about this order" }).click();
  await view.getByRole("alert").waitFor({ timeout: 10_000 });
  expect(await view.getByRole("alert").allTextContents()).toEqual(["Could not ask about this order. Try again."]);
});
