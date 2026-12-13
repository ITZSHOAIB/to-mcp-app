// Tracer bullet: an app config goes through the build, the server and a host, and the
// unchanged component renders the open tool's data.
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import type { FrameLocator } from "playwright";
import { afterAll, beforeAll, expect, it } from "vitest";
import { type AppHandlers, registerApps } from "../src/server.js";
import { buildFixture } from "./build-fixture.js";
import { type Host, startHost } from "./e2e/harness.js";

let host: Host;
beforeAll(async () => {
  host = await startHost();
});
afterAll(() => host?.close());

/** Builds a fixture, opens its app with the given data, and returns the View's frame. */
async function openApp(
  fixture: string,
  app: string,
  data: Record<string, unknown>,
  actions: AppHandlers["actions"] = {},
): Promise<FrameLocator> {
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
  return page.frameLocator("iframe[title=View]");
}

it("renders the component with props from the open tool's data", async () => {
  const view = await openApp("basic", "greeting", { name: "Ada" });
  const heading = view.getByRole("heading");
  await heading.waitFor();
  expect(await heading.textContent()).toBe("Hello, Ada");
});

it("shows an alert when the app's props function throws", async () => {
  const view = await openApp("throwing-props", "profile", {});
  const alert = view.getByRole("alert");
  await alert.waitFor({ timeout: 10_000 });
  expect(await alert.textContent()).toMatch(/profile.*props/i);
});

it("calls a tool action and re-renders with the handler's data merged into the props", async () => {
  const view = await openApp(
    "actions",
    "notes",
    { notes: ["First"] },
    {
      onAdd: async ({ text }) => ({ data: { notes: ["First", String(text)] } }),
    },
  );
  await view.getByText("First").waitFor();
  await view.getByRole("button", { name: "Add note" }).click();
  await view.getByText("Call back").waitFor({ timeout: 10_000 });
  expect(await view.getByRole("listitem").allTextContents()).toEqual(["First", "Call back"]);
});

it("shows an alert when a tool action fails, and keeps the component", async () => {
  const view = await openApp(
    "actions",
    "notes",
    { notes: ["First"] },
    {
      onAdd: async () => {
        throw new Error("not allowed");
      },
    },
  );
  await view.getByRole("button", { name: "Add note" }).click();
  await view.getByRole("alert").waitFor({ timeout: 10_000 });
  expect(await view.getByRole("alert").textContent()).toMatch(/onAdd/);
  expect(await view.getByText("First").count()).toBe(1);
});
