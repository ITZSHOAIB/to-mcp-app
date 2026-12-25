// The host connection: a component inside a View reads the host's context and asks the host for things.
import { afterAll, beforeAll, expect, it } from "vitest";
import { type Host, openApp, startHost } from "./e2e/harness.js";

let host: Host;
beforeAll(async () => {
  host = await startHost();
});
afterAll(() => host?.close());

async function open(fixture = "host", app = "panel") {
  const opened = await openApp(host, fixture, app, {});
  await opened.view.getByRole("heading", { name: "Panel" }).waitFor({ timeout: 10_000 });
  return { ...opened, requests: () => opened.page.evaluate(() => window.requests) };
}

it("gives the component the host's context and tells it about changes", async () => {
  const { page, view } = await open();
  await expect.poll(() => view.locator("output").textContent()).toBe("light en-GB inline 8");
  await page.evaluate(() => window.setHostTheme("dark"));
  await expect.poll(() => view.locator("output").textContent()).toBe("dark en-GB inline 8");
});

it("carries the component's display mode, link and download requests to the host", async () => {
  const { view, requests } = await open();
  for (const name of ["Full screen", "Docs", "Download"]) await view.getByRole("button", { name }).click();
  await expect.poll(requests).toEqual(["display fullscreen", "link https://example.com/docs", "download 1"]);
});

const capabilities = (page: import("playwright").Page) => page.evaluate(() => window.viewCapabilities());

it("declares no display modes for an app that lists none", async () => {
  const { page } = await open();
  expect(await capabilities(page)).toEqual({});
});

it("declares the display modes the app config lists", async () => {
  const { page } = await open("display-modes", "wide_panel");
  expect(await capabilities(page)).toEqual({ availableDisplayModes: ["inline", "fullscreen", "pip"] });
});
