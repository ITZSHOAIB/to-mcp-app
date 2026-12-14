// Message and context actions: the View sends them to the host's conversation, context first.
import type { Page } from "playwright";
import { afterAll, beforeAll, expect, it } from "vitest";
import { type Host, openApp, startHost } from "./e2e/harness.js";

let host: Host;
beforeAll(async () => {
  host = await startHost();
});
afterAll(() => host?.close());

const CONTEXT = { kind: "context", text: "The user is looking at order A-100." };
const MESSAGE = { kind: "message", text: "Tell me about order A-100." };

async function click(button: string, setup?: (page: Page) => Promise<void>) {
  const { page, view } = await openApp(host, "conversation", "order", { id: "A-100" });
  await view.getByRole("heading", { name: "Order A-100" }).waitFor({ timeout: 10_000 });
  await setup?.(page);
  await view.getByRole("button", { name: button }).click();
  return { page, view, conversation: () => page.evaluate(() => window.conversation) };
}

it("sends the context before the message, waiting for the host to take it", async () => {
  const { conversation } = await click("Ask about it");
  await expect.poll(conversation).toEqual([CONTEXT, MESSAGE]);
});

it("updates the context alone, with no message", async () => {
  const { conversation } = await click("Show it");
  await expect.poll(conversation).toEqual([CONTEXT]);
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(await conversation()).toEqual([CONTEXT]);
});

it("sends a message alone", async () => {
  const { conversation } = await click("Say it");
  await expect.poll(conversation).toEqual([{ kind: "message", text: "Order A-100 looks right." }]);
});

it("shows an alert and sends no message when the host refuses the context", async () => {
  const { view, conversation } = await click("Ask about it", (page) =>
    page.evaluate(() => {
      window.failContext = true;
    }),
  );
  await view.getByRole("alert").waitFor({ timeout: 10_000 });
  expect(await view.getByRole("alert").textContent()).toMatch(/onAsk/);
  expect(await conversation()).toEqual([]);
});
