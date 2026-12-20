import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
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
      version: 4,
      apps: [
        {
          name: "greeting",
          description: "Greet the user by name.",
          html: "greeting.html",
          inputSchema: { type: "object", properties: {} },
          actions: [],
          routes: [],
        },
      ],
    });
  });

  it("reads app configs with the aliases of the project's Vite config file", async () => {
    const configFile = fileURLToPath(new URL("./fixtures/config-file/vite.config.ts", import.meta.url));
    const outDir = await buildFixture("config-file", undefined, { configFile });
    const manifest = JSON.parse(await readFile(join(outDir, "manifest.json"), "utf8"));
    expect(manifest.apps[0].description).toBe("Say hello.");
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

  it("lists the bridge routes in the manifest", async () => {
    const outDir = await buildFixture("bridge");
    const manifest = JSON.parse(await readFile(join(outDir, "manifest.json"), "utf8"));
    expect(manifest.apps[0].routes).toEqual([
      { route: "GET /api/orders", query: ["status"] },
      { route: "GET /api/orders/:id" },
      { route: "POST /api/orders/:id/refund", write: true },
    ]);
  });

  it("lists an app's direct origins in the manifest, and leaves the field out without any", async () => {
    const outDir = await buildFixture("edges");
    const manifest = JSON.parse(await readFile(join(outDir, "manifest.json"), "utf8"));
    expect(manifest.apps[0].direct).toEqual(["https://cdn.test"]);
    const plain = JSON.parse(await readFile(join(await buildFixture("bridge"), "manifest.json"), "utf8"));
    expect(plain.apps[0]).not.toHaveProperty("direct");
  });

  it("leaves message and context actions out of the manifest: the host runs them, not the server", async () => {
    const outDir = await buildFixture("conversation");
    const manifest = JSON.parse(await readFile(join(outDir, "manifest.json"), "utf8"));
    expect(manifest.apps[0].actions).toEqual([]);
  });

  it("builds several apps into one manifest, each with its own View", async () => {
    const outDir = await buildFixture("multi");
    const manifest = JSON.parse(await readFile(join(outDir, "manifest.json"), "utf8"));
    expect(manifest.apps.map((app: { name: string }) => app.name)).toEqual(["alpha", "beta"]);
    for (const name of ["alpha", "beta"]) {
      await expect(readFile(join(outDir, `${name}.html`), "utf8")).resolves.toContain("<!doctype html>");
    }
  });

  it("writes the open tool's input schema into the manifest", async () => {
    const outDir = await buildFixture("input");
    const manifest = JSON.parse(await readFile(join(outDir, "manifest.json"), "utf8"));
    expect(manifest.apps[0].inputSchema).toMatchObject({
      type: "object",
      properties: { status: { enum: ["open", "shipped"] } },
      required: ["status"],
    });
  });

  it("inlines relative images and fonts into the HTML", async () => {
    const html = await readFile(join(await buildFixture("assets"), "brand.html"), "utf8");
    const markup = html.replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/g, "$1$2");
    expect(html).toMatch(/data:image\/png;base64,/);
    expect(html).toMatch(/data:font\/woff2;base64,/);
    // Decoded, the font is still the file on disk: nothing was altered on the way in.
    const font = /data:font\/woff2;base64,([A-Za-z0-9+/=]+)/.exec(html)?.[1] ?? "";
    expect(Buffer.from(font, "base64")).toEqual(
      await readFile(new URL("./fixtures/assets/brand.woff2", import.meta.url)),
    );
    expect(html).not.toMatch(/logo\.png|brand\.woff2/);
    expect(markup).not.toMatch(/<link\b/);
  });

  it("resolves import.meta.env at build time", async () => {
    // Vite reads VITE_* variables from the environment of the build, like it does from .env files.
    process.env.VITE_GREETING = "Hello from env";
    try {
      const html = await readFile(join(await buildFixture("assets"), "brand.html"), "utf8");
      expect(html).toContain("Hello from env");
      expect(html).not.toContain("import.meta.env");
    } finally {
      delete process.env.VITE_GREETING;
    }
  });

  it("takes process.env values from Vite's define, like any other build-time constant", async () => {
    const outDir = await buildFixture("env", undefined, { define: { "process.env.API_NAME": '"acme"' } });
    const html = await readFile(join(outDir, "env.html"), "utf8");
    expect(html).toContain("acme");
    expect(html).not.toContain("process.env.API_NAME");
  });

  it("names the file and the cause when an import cannot be resolved, without blaming window", async () => {
    const error = await buildFixture("bad-import").catch((e: Error) => e);
    expect(String((error as Error).message)).toMatch(/gone\.app\.tsx[\s\S]*does-not-exist/);
    expect(String((error as Error).message)).not.toMatch(/window or document/);
  });

  it("names the file and the cause when an input schema cannot become JSON Schema", async () => {
    const error = await buildFixture("bad-input").catch((e: Error) => e);
    expect(String((error as Error).message)).toMatch(/dates\.app\.tsx[\s\S]*input[\s\S]*Date/i);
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
