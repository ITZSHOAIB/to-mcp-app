// Action outcomes: a callback prop resolves when its action worked and rejects when it was refused or failed.
import { afterAll, beforeAll, expect, it } from "vitest";
import { type Host, openApp, startHost } from "./e2e/harness.js";

let host: Host;
beforeAll(async () => {
  host = await startHost();
});
afterAll(() => host?.close());

async function open(fixture = "outcomes", options: { srcdoc?: boolean } = {}) {
  const opened = await openApp(
    host,
    fixture,
    "form",
    {},
    {
      onSave: (args) => {
        if (args.text === "bad") throw new Error("that text is not allowed");
        return {};
      },
    },
    undefined,
    options,
  );
  await opened.view.getByRole("heading", { name: "Form" }).waitFor({ timeout: 10_000 });
  const click = async (name: string, outcome: string | RegExp) => {
    await opened.view.getByRole("button", { name }).click();
    await expect.poll(() => opened.view.locator("output").textContent()).toMatch(outcome);
  };
  return { ...opened, click };
}

it("resolves the callback when the action worked", async () => {
  const { click } = await open();
  await click("Save good", /^ok$/);
});

it("rejects it as refused, with the server's text, and still shows the View's own error", async () => {
  const { view, click } = await open();
  await click("Save bad", /^refused: .*that text is not allowed/);
  expect(await view.getByRole("alert").textContent()).toMatch(/onSave action failed: .*not allowed/);
});

it("rejects it as refused when the host answers with an error", async () => {
  const { page, click } = await open();
  await page.evaluate(() => {
    window.failContext = true;
  });
  await click("Tell", /^refused: .*the host refused the context/);
});

it("rejects it as failed when the call never left the View", async () => {
  const { click } = await open();
  await click("Save broken", "failed: these arguments cannot be built");
});

it("rejects it as refused when the host refuses the message", async () => {
  const { page, click } = await open();
  await page.evaluate(() => {
    window.refuseMessages = true;
  });
  await click("Say", /^refused: the host refused the message/);
});

// A srcdoc View shares its parent's origin, so the parent's postMessage throws the parent's DOMException.
it.each([false, true])(
  "rejects it as failed when the call cannot be posted to the host (srcdoc: %s)",
  async (srcdoc) => {
    const { click } = await open("outcomes", { srcdoc });
    await click("Save unsendable", /^failed:/);
  },
);

it("leaves the error to the component with actionErrors: false", async () => {
  const { view, click } = await open("own-errors");
  await click("Save bad", /^refused:/);
  expect(await view.getByRole("alert").count()).toBe(0);
});
