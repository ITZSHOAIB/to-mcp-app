// The manifest the build writes and the server reads, so the server never imports an app (ADR 0004).

export const MANIFEST_VERSION = 2;
export const MANIFEST_FILE = "manifest.json";

export type ManifestApp = {
  name: string;
  description: string;
  /** View file name, relative to the build folder. */
  html: string;
  /** JSON Schema of the open tool's arguments. */
  inputSchema: Record<string, unknown>;
  /** The tool actions: each is an app-only tool named `<app>__<prop>`. */
  actions: ManifestAction[];
};

/** The app-only tool of a tool action. */
export const actionToolName = (app: string, prop: string) => `${app}__${prop}`;

export type ManifestAction = {
  prop: string;
  tool: string;
  /** JSON Schema of the tool's arguments. */
  inputSchema: Record<string, unknown>;
};

export type Manifest = { version: typeof MANIFEST_VERSION; apps: ManifestApp[] };

export function parseManifest(value: unknown): Manifest {
  const fail = (why: string): never => {
    throw new Error(`to-mcp-app: invalid manifest: ${why}.`);
  };
  const manifest = value as Partial<Manifest> | null;
  if (typeof manifest !== "object" || manifest === null) return fail("not an object");
  if (manifest.version !== MANIFEST_VERSION) {
    return fail(`it is version ${String(manifest.version)}, this server reads version ${MANIFEST_VERSION}; rebuild it`);
  }
  if (!Array.isArray(manifest.apps)) return fail("no apps list");

  const names = new Set<string>();
  const tools = new Set<string>();
  for (const app of manifest.apps) {
    if (typeof app?.name !== "string" || typeof app.description !== "string") return fail("an app lacks a name");
    if (typeof app.html !== "string" || !/^[\w.-]+\.html$/.test(app.html) || app.html.startsWith(".")) {
      return fail(`app "${app.name}" has an html path outside the build folder`);
    }
    if (typeof app.inputSchema !== "object" || app.inputSchema === null)
      return fail(`app "${app.name}" lacks a schema`);
    if (!Array.isArray(app.actions)) return fail(`app "${app.name}" lacks an actions list`);
    for (const action of app.actions) {
      if (typeof action?.inputSchema !== "object" || action.inputSchema === null) {
        return fail(`app "${app.name}" has an action without an input schema`);
      }
      if (typeof action?.prop !== "string" || action.tool !== actionToolName(app.name, action.prop)) {
        return fail(`app "${app.name}" has an action whose tool is not "${app.name}__<prop>"`);
      }
    }
    for (const tool of [app.name, ...app.actions.map((action) => action.tool)]) {
      if (tools.has(tool)) return fail(`the tool name "${tool}" is used twice; rename an app or an action`);
      tools.add(tool);
    }
    if (names.has(app.name)) return fail(`app "${app.name}" appears twice`);
    names.add(app.name);
  }
  return manifest as Manifest;
}
