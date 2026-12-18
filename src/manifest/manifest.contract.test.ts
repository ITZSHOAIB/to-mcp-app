import { describe, expect, it } from "vitest";
import { MANIFEST_VERSION, parseManifest } from "./manifest.contract.js";

const app = {
  name: "greeting",
  description: "Greet the user.",
  html: "greeting.html",
  inputSchema: { type: "object" },
  actions: [{ prop: "onAdd", tool: "greeting__onAdd", inputSchema: { type: "object" } }],
  routes: [{ route: "GET /api/greetings", query: ["lang"] }],
};

describe("parseManifest", () => {
  it("accepts a manifest of the current version", () => {
    expect(parseManifest({ version: MANIFEST_VERSION, apps: [app] })).toEqual({
      version: MANIFEST_VERSION,
      apps: [app],
    });
  });

  it("accepts an app's direct origins", () => {
    const direct = { ...app, direct: ["https://cdn.example.com"] };
    expect(parseManifest({ version: MANIFEST_VERSION, apps: [direct] }).apps[0]).toEqual(direct);
  });

  it("rejects a manifest from an incompatible build", () => {
    expect(() => parseManifest({ version: 1, apps: [app] })).toThrow(/version 1.*rebuild/);
  });

  it.each([
    ["no apps list", { version: MANIFEST_VERSION }],
    ["an app without html", { version: MANIFEST_VERSION, apps: [{ ...app, html: undefined }] }],
    [
      "an html path outside the build folder",
      { version: MANIFEST_VERSION, apps: [{ ...app, html: "../secret.html" }] },
    ],
    ["an app without an actions list", { version: MANIFEST_VERSION, apps: [{ ...app, actions: undefined }] }],
    [
      "an action whose tool is not <app>__<prop>",
      { version: MANIFEST_VERSION, apps: [{ ...app, actions: [{ prop: "onAdd", tool: "other", inputSchema: {} }] }] },
    ],
    [
      "tool names that collide",
      { version: MANIFEST_VERSION, apps: [app, { ...app, name: "greeting__onAdd", actions: [] }] },
    ],
    [
      "an action without an input schema",
      { version: MANIFEST_VERSION, apps: [{ ...app, actions: [{ prop: "onAdd", tool: "greeting__onAdd" }] }] },
    ],
    [
      "an action whose input schema is not an object",
      {
        version: MANIFEST_VERSION,
        apps: [{ ...app, actions: [{ prop: "onAdd", tool: "greeting__onAdd", inputSchema: { type: "string" } }] }],
      },
    ],
    ["duplicate app names", { version: MANIFEST_VERSION, apps: [app, app] }],
    ["direct origins that are not a list", { version: MANIFEST_VERSION, apps: [{ ...app, direct: "https://a.com" }] }],
    [
      "a direct value that is not an https origin",
      { version: MANIFEST_VERSION, apps: [{ ...app, direct: ["http://a.com"] }] },
    ],
    ["an app without a routes list", { version: MANIFEST_VERSION, apps: [{ ...app, routes: undefined }] }],
    ["a route that is not a string", { version: MANIFEST_VERSION, apps: [{ ...app, routes: [{ route: 1 }] }] }],
    [
      "a route whose query keys are not strings",
      { version: MANIFEST_VERSION, apps: [{ ...app, routes: [{ route: "GET /a", query: [1] }] }] },
    ],
    [
      "a route whose write is not a boolean",
      { version: MANIFEST_VERSION, apps: [{ ...app, routes: [{ route: "POST /a", write: "yes" }] }] },
    ],
    [
      "an action named like the bridge tool",
      {
        version: MANIFEST_VERSION,
        apps: [{ ...app, actions: [{ prop: "fetch", tool: "greeting__fetch", inputSchema: { type: "object" } }] }],
      },
    ],
  ])("rejects %s", (_, value) => {
    expect(() => parseManifest(value)).toThrow(/manifest/);
  });
});
