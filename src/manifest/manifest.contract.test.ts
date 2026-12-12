import { describe, expect, it } from "vitest";
import { MANIFEST_VERSION, parseManifest } from "./manifest.contract.js";

const app = {
  name: "greeting",
  description: "Greet the user.",
  html: "greeting.html",
  inputSchema: { type: "object" },
};

describe("parseManifest", () => {
  it("accepts a manifest of the current version", () => {
    expect(parseManifest({ version: MANIFEST_VERSION, apps: [app] })).toEqual({ version: 1, apps: [app] });
  });

  it("rejects a manifest from an incompatible build", () => {
    expect(() => parseManifest({ version: 2, apps: [app] })).toThrow(/version 2.*rebuild/);
  });

  it.each([
    ["no apps list", { version: 1 }],
    ["an app without html", { version: 1, apps: [{ ...app, html: undefined }] }],
    ["an html path outside the build folder", { version: 1, apps: [{ ...app, html: "../secret.html" }] }],
    ["duplicate app names", { version: 1, apps: [app, app] }],
  ])("rejects %s", (_, value) => {
    expect(() => parseManifest(value)).toThrow(/manifest/);
  });
});
