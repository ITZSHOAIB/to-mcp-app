// Wrapper and theme: the View wraps the component in the app's providers and follows the
// host's theme through shadcn variables, unless the app opts out with `theme: false`.
import type { FrameLocator, Page } from "playwright";
import { afterAll, beforeAll, expect, it } from "vitest";
import { type Host, openApp, startHost } from "./e2e/harness.js";
import { HOST_COLORS } from "./e2e/host/colors.js";

let host: Host;
beforeAll(async () => {
  host = await startHost();
});
afterAll(() => host?.close());

/** Waits for the price to render, then reads its colors and whether the View is in dark mode. */
async function look(view: FrameLocator) {
  const price = view.getByText("12 EUR");
  await price.waitFor({ timeout: 10_000 });
  return price.evaluate((el) => ({
    background: getComputedStyle(el).backgroundColor,
    color: getComputedStyle(el).color,
    dark: document.documentElement.classList.contains("dark"),
  }));
}

async function switchTheme(page: Page, view: FrameLocator, theme: "light" | "dark") {
  await page.evaluate((next) => window.setHostTheme(next), theme);
  await expect.poll(async () => (await look(view)).dark).toBe(theme === "dark");
}

it("wraps the component in its providers and follows the host's light and dark theme", async () => {
  const { page, view } = await openApp(host, "themed", "price", { amount: 12 });
  expect(await look(view)).toEqual({
    background: HOST_COLORS.light.background,
    color: HOST_COLORS.light.text,
    dark: false,
  });

  await switchTheme(page, view, "dark");
  expect(await look(view)).toEqual({
    background: HOST_COLORS.dark.background,
    color: HOST_COLORS.dark.text,
    dark: true,
  });
});

it("leaves the component's own styles alone with theme: false", async () => {
  const { page, view } = await openApp(host, "own-theme", "own_price", { amount: 12 });
  const own = { background: "rgb(1, 2, 3)", color: "rgb(4, 5, 6)", dark: false };
  expect(await look(view)).toEqual(own);

  await page.evaluate(() => window.setHostTheme("dark"));
  await page.waitForTimeout(300);
  expect(await look(view)).toEqual(own);
});
