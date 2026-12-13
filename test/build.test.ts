import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildFixture } from "./build-fixture.js";

describe("mcpApps build", () => {
  it("emits one self-contained HTML file per app and a manifest", async () => {
    const outDir = await buildFixture("basic");

    const html = await readFile(join(outDir, "greeting.html"), "utf8");
    // Judge the markup with script bodies removed: inlined code may contain any string.
    const markup = html.replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/g, "$1$2");
    expect(html).toMatch(/<script type="module"[^>]*>[\s\S]+<\/script>/);
    expect(markup).not.toMatch(/<script[^>]+src=/);
    expect(markup).not.toMatch(/<link\b/);
    expect(markup).toMatch(/<style[^>]*>[^<]*\.greeting-title/);

    const manifest = JSON.parse(await readFile(join(outDir, "manifest.json"), "utf8"));
    expect(manifest).toEqual({
      version: 2,
      apps: [
        {
          name: "greeting",
          description: "Greet the user by name.",
          html: "greeting.html",
          inputSchema: { type: "object", properties: {} },
          actions: [],
        },
      ],
    });
  });

  it("lists each tool action in the manifest", async () => {
    const outDir = await buildFixture("actions");
    const manifest = JSON.parse(await readFile(join(outDir, "manifest.json"), "utf8"));
    expect(manifest.apps[0].actions).toMatchObject([
      {
        prop: "onAdd",
        tool: "notes__onAdd",
        inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      },
    ]);
  });

  it("leaves message and context actions out of the manifest: the host runs them, not the server", async () => {
    const outDir = await buildFixture("conversation");
    const manifest = JSON.parse(await readFile(join(outDir, "manifest.json"), "utf8"));
    expect(manifest.apps[0].actions).toEqual([]);
  });

  it("replaces only its own earlier output, never other files in the output folder", async () => {
    const outDir = await buildFixture("basic");
    await writeFile(join(outDir, "keep-me.txt"), "not ours");
    await writeFile(join(outDir, "manifest.json"), JSON.stringify({ version: 1, apps: [{ html: "old.html" }] }));
    await writeFile(join(outDir, "old.html"), "stale");

    await buildFixture("basic", outDir);
    expect(await readFile(join(outDir, "keep-me.txt"), "utf8")).toBe("not ours");
    await expect(readFile(join(outDir, "old.html"), "utf8")).rejects.toThrow(/ENOENT/);
  });

  it("leaves the previous build intact when a View fails to build", async () => {
    const outDir = await buildFixture("basic");
    await expect(buildFixture("missing-style", outDir)).rejects.toThrow(/missing\.css/);

    const manifest = JSON.parse(await readFile(join(outDir, "manifest.json"), "utf8"));
    for (const app of manifest.apps) {
      await expect(readFile(join(outDir, app.html), "utf8")).resolves.toContain("<!doctype html>");
    }
  });

  it("fails the build, naming the file, when an app config crashes on import", async () => {
    await expect(buildFixture("broken")).rejects.toThrow(/broken\.app\.tsx[\s\S]*window/);
  });

  it("fails the build when a file does not export an app", async () => {
    await expect(buildFixture("not-an-app")).rejects.toThrow(/plain\.app\.tsx must export default toMcpApp/);
  });
});
