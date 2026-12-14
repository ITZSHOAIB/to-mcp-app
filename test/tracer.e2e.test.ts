// Tracer bullet: an app config goes through the build, the server and a host, and the
// unchanged component renders the open tool's data.
import { afterAll, beforeAll, expect, it } from "vitest";
import { type Host, openApp, startHost } from "./e2e/harness.js";

let host: Host;
beforeAll(async () => {
  host = await startHost();
});
afterAll(() => host?.close());

it("renders the component with props from the open tool's data", async () => {
  const { view } = await openApp(host, "basic", "greeting", { name: "Ada" });
  const heading = view.getByRole("heading");
  await heading.waitFor();
  expect(await heading.textContent()).toBe("Hello, Ada");
});

it("shows an alert when the app's props function throws", async () => {
  const { view } = await openApp(host, "throwing-props", "profile", {});
  const alert = view.getByRole("alert");
  await alert.waitFor({ timeout: 10_000 });
  expect(await alert.textContent()).toMatch(/profile.*props/i);
});

it("calls a tool action and re-renders with the handler's data merged into the props", async () => {
  const { view } = await openApp(
    host,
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
  const { view } = await openApp(
    host,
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
