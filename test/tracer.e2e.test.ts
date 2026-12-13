// Tracer bullet: an app config goes through the build, the server and a host, and the
// unchanged component renders the open tool's data.
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { afterAll, beforeAll, expect, it } from "vitest";
import { registerApps } from "../src/server.js";
import { buildFixture } from "./build-fixture.js";
import { type Host, startHost } from "./e2e/harness.js";

let host: Host;
beforeAll(async () => {
  host = await startHost();
});
afterAll(() => host?.close());

it("renders the component with props from the open tool's data", async () => {
  const dir = await buildFixture("basic");
  const server = new McpServer({ name: "e2e", version: "0.0.0" });
  registerApps(server, { dir, apps: { greeting: { open: () => ({ text: "Greeted Ada.", data: { name: "Ada" } }) } } });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: "e2e-host", version: "0.0.0" });
  await client.connect(clientSide);

  const result = await client.callTool({ name: "greeting", arguments: {} });
  const { contents } = await client.readResource({ uri: "ui://greeting/view.html" });
  const html = (contents[0] as { text: string }).text;

  const page = await host.open();
  await page.evaluate(([view, toolResult]) => window.showApp(view, toolResult), [html, result] as const);
  const heading = page.frameLocator("iframe[title=View]").getByRole("heading");
  await heading.waitFor();
  expect(await heading.textContent()).toBe("Hello, Ada");
});
