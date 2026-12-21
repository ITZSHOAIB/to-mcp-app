// Manual run for #19, not part of CI (see docs/research/external-app.md): the template's own Items component,
// built with scripts/external-app/setup.mjs, runs in the fake host against the template's real backend.
// Run it with: corepack pnpm external
import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/server";
import type { Page } from "playwright";
import { afterAll, beforeAll, expect, it } from "vitest";
import { registerApps } from "../../src/server.js";
import { type Host, openServer, startHost } from "../../test/e2e/harness.js";

const frontend = process.env.EXTERNAL_APP_FRONTEND ?? "";
const api = process.env.EXTERNAL_APP_API ?? "http://localhost:8000";
const username = process.env.EXTERNAL_APP_USER ?? "admin@example.com";
const password = process.env.EXTERNAL_APP_PASSWORD ?? "changethis";

let host: Host;
let token: string;
const created: string[] = [];

type Item = { id: string; title: string; description: string | null };

const upstream = async (path: string, init: RequestInit = {}) =>
  fetch(`${api}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, ...init.headers } });
const items = async () => ((await (await upstream("/api/v1/items/?limit=100")).json()) as { data: Item[] }).data;

beforeAll(async () => {
  if (!frontend) throw new Error("set EXTERNAL_APP_FRONTEND to the template's frontend directory");
  const login = await fetch(`${api}/api/v1/login/access-token`, {
    method: "POST",
    body: new URLSearchParams({ username, password }),
  });
  expect(login.status, "the template's backend must be running and accept the superuser").toBe(200);
  token = ((await login.json()) as { access_token: string }).access_token;
  host = await startHost();
});

afterAll(async () => {
  for (const id of created) await upstream(`/api/v1/items/${id}`, { method: "DELETE" });
  await host?.close();
});

async function openItems() {
  const server = new McpServer({ name: "external-items", version: "0.0.0" });
  registerApps(server, {
    dir: join(frontend, "dist/mcp"),
    apps: {
      items: {
        open: () => ({ text: "Opened items.", data: {} }),
        // The component's own bearer token is dropped by the bridge; the server sends its own.
        forward: (_req, ctx) => ctx.send(api, { headers: { authorization: `Bearer ${token}` } }),
      },
    },
  });
  const opened = await openServer(host, server, "items");
  // The fake host leaves the frame at the browser default (300 by 150), where a dialog does not fit. A chat client gives a View room.
  await opened.page
    .locator("iframe[title=View]")
    .evaluate((frame) => frame.setAttribute("style", "width: 720px; height: 560px"));
  return opened;
}

/** Messages the page logged as errors, to see what the component or the bridge complained about. */
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
};

it("lists, adds, edits and deletes an item, unchanged, through the bridge", async () => {
  const { page, view } = await openItems();
  const errors = watch(page);
  const title = `to-mcp-app ${Date.now()}`;

  // List: the component's own GET /api/v1/items/?skip=0&limit=100.
  await view.getByRole("heading", { name: "Items" }).waitFor({ timeout: 20_000 });
  await view.getByRole("button", { name: "Add Item" }).waitFor();

  // Add: POST with a JSON body, then the component refetches the list.
  await view.getByRole("button", { name: "Add Item" }).click();
  await view.getByPlaceholder("Title").fill(title);
  await view.getByPlaceholder("Description").fill("made in the fake host");
  await view.getByRole("button", { name: "Save" }).click();
  await view.getByText("Item created successfully").waitFor({ timeout: 15_000 });
  const row = view.getByRole("row", { name: new RegExp(title) });
  await row.waitFor();
  const added = (await items()).find((item) => item.title === title);
  expect(added?.description).toBe("made in the fake host");
  created.push(added?.id ?? "");

  // Edit: PUT with a JSON body.
  await row.getByRole("button").last().click();
  await view.getByRole("menuitem", { name: "Edit Item" }).click();
  await view.getByPlaceholder("Title").fill(`${title} edited`);
  await view.getByRole("button", { name: "Save" }).click();
  await view.getByText("Item updated successfully").waitFor({ timeout: 15_000 });
  await view.getByRole("row", { name: new RegExp(`${title} edited`) }).waitFor();
  expect((await items()).some((item) => item.title === `${title} edited`)).toBe(true);

  // Delete: DELETE with no body.
  await view
    .getByRole("row", { name: new RegExp(`${title} edited`) })
    .getByRole("button")
    .last()
    .click();
  await view.getByRole("menuitem", { name: "Delete Item" }).click();
  await view.getByRole("button", { name: "Delete", exact: true }).click();
  // Not the row going away: while a dialog is open the table is aria-hidden, so a role query finds no row at all.
  await view.getByText("The item was deleted successfully").waitFor({ timeout: 15_000 });
  await view.getByRole("row", { name: new RegExp(`${title} edited`) }).waitFor({ state: "detached", timeout: 15_000 });
  expect((await items()).some((item) => item.id === added?.id)).toBe(false);
  created.pop();

  expect(errors).toEqual([]);
});
