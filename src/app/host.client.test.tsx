import type { App } from "@modelcontextprotocol/ext-apps";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, expectTypeOf, it } from "vitest";
import { useHost } from "../index.js";

it("is null outside a View, so a component still works in its own app", () => {
  const Probe = () => createElement("p", null, String(useHost()));
  expect(renderToStaticMarkup(createElement(Probe))).toBe("<p>null</p>");
});

// The shape a UI library may type its host by, without depending on the SDK. Checked by `typecheck`.
type Mode = "inline" | "pip" | "fullscreen";
type HostShape = {
  getHostContext(): { displayMode?: string; availableDisplayModes?: readonly string[] } | undefined;
  addEventListener(event: "hostcontextchanged", handler: (params: unknown) => void): void;
  removeEventListener(event: "hostcontextchanged", handler: (params: unknown) => void): void;
  requestDisplayMode(params: { mode: Mode }): Promise<{ mode: string }>;
};

it("gives a library the host by shape alone", () => {
  expectTypeOf<App>().toExtend<HostShape>();
});
