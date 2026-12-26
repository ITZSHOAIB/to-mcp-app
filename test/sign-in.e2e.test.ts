// Sign-in: an open tool that asks for it still opens its View in some hosts, which then says why it is empty.
import { McpServer } from "@modelcontextprotocol/server";
import { afterAll, beforeAll, expect, it } from "vitest";
import { AuthRequired, registerApps } from "../src/server.js";
import { buildFixture } from "./build-fixture.js";
import { type Host, openServer, startHost } from "./e2e/harness.js";

let host: Host;
beforeAll(async () => {
  host = await startHost();
});
afterAll(() => host?.close());

it("shows the open tool's error instead of running props on it", async () => {
  const server = new McpServer({ name: "e2e", version: "0.0.0" });
  registerApps(server, {
    dir: await buildFixture("conversation"),
    apps: {
      order: {
        open: () => {
          throw new AuthRequired({
            resourceMetadata: "https://mcp.test/.well-known/oauth-protected-resource",
            description: "Sign in to see your orders.",
          });
        },
      },
    },
  });
  const { view } = await openServer(host, server, "order");
  await expect
    .poll(() => view.getByRole("alert").textContent(), { timeout: 10_000 })
    .toBe("Sign in to see your orders.");
  expect(await view.getByRole("heading").count()).toBe(0);
});
