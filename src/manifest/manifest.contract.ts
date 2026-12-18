// The manifest the build writes and the server reads, so the server never imports an app (ADR 0004).
import { type BridgeRoute, bridgeToolName } from "../bridge/bridge.contract.js";
import { isDirectOrigin } from "../direct/direct.contract.js";

export const MANIFEST_VERSION = 4;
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
  /** The bridge routes; with any, the app has the app-only tool `<app>__fetch`. */
  routes: BridgeRoute[];
  /** The origins the View may fetch itself (direct fetch). Left out when there are none. */
  direct?: string[];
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
      if (action?.inputSchema?.type !== "object") {
        return fail(`app "${app.name}" has an action whose input schema is not an object`);
      }
      if (typeof action?.prop !== "string" || action.tool !== actionToolName(app.name, action.prop)) {
        return fail(`app "${app.name}" has an action whose tool is not "${app.name}__<prop>"`);
      }
    }
    if (!Array.isArray(app.routes)) return fail(`app "${app.name}" lacks a routes list`);
    for (const route of app.routes) {
      const query = route?.query;
      if (
        typeof route?.route !== "string" ||
        (query !== undefined && !query.every?.((key) => typeof key === "string")) ||
        (route.write !== undefined && typeof route.write !== "boolean")
      ) {
        return fail(`app "${app.name}" has a route that is not { route, query?, write? }`);
      }
    }
    if (app.direct !== undefined && !(Array.isArray(app.direct) && app.direct.every(isDirectOrigin))) {
      return fail(`app "${app.name}" has direct origins that are not a list of https origins`);
    }
    const bridge = app.routes.length ? [bridgeToolName(app.name)] : [];
    for (const tool of [app.name, ...app.actions.map((action) => action.tool), ...bridge]) {
      if (tools.has(tool)) return fail(`the tool name "${tool}" is used twice; rename an app or an action`);
      tools.add(tool);
    }
    if (names.has(app.name)) return fail(`app "${app.name}" appears twice`);
    names.add(app.name);
  }
  return manifest as Manifest;
}
