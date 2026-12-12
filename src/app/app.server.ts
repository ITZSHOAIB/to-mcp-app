// registerApps(): each app in the build's manifest becomes an open tool and a View resource.
// The server reads the manifest, never the app configs (ADR 0004).

import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { type AuthInfo, type CallToolResult, fromJsonSchema, type McpServer } from "@modelcontextprotocol/server";
import { MANIFEST_FILE, type Manifest, parseManifest } from "../manifest/manifest.contract.js";

export type OpenContext = { authInfo: AuthInfo | undefined };

export type AppHandlers = {
  /** Runs when the model opens the View. `text` goes to the model, `data` to the View's props. */
  open: (args: Record<string, unknown>, ctx: OpenContext) => Promise<OpenResult> | OpenResult;
};

export type OpenResult = { text: string; data?: Record<string, unknown> };

export type RegisterAppsOptions = {
  /** The build folder: the `outDir` given to `mcpApps()`. */
  dir: string;
  apps: Record<string, AppHandlers>;
};

const manifests = new Map<string, Manifest>();
const views = new Map<string, Promise<string>>();

export function registerApps(server: McpServer, options: RegisterAppsOptions) {
  const dir = resolve(options.dir);
  const manifest = loadManifest(dir);

  const names = new Set(manifest.apps.map((app) => app.name));
  for (const app of manifest.apps) {
    if (!options.apps[app.name]) {
      throw new Error(`to-mcp-app: the manifest has app "${app.name}" but registerApps has no handler for it.`);
    }
  }
  for (const name of Object.keys(options.apps)) {
    if (!names.has(name)) {
      throw new Error(
        `to-mcp-app: registerApps has a handler for "${name}", which is not in ${join(dir, MANIFEST_FILE)}.`,
      );
    }
  }

  for (const app of manifest.apps) {
    const handlers = options.apps[app.name] as AppHandlers;
    const uri = `ui://${app.name}/view.html`;
    const file = join(dir, app.html);

    registerAppResource(server, app.name, uri, { mimeType: RESOURCE_MIME_TYPE }, async () => ({
      contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: await readView(file), _meta: { ui: { csp: {} } } }],
    }));

    registerAppTool(
      server,
      app.name,
      {
        description: app.description,
        inputSchema: fromJsonSchema<Record<string, unknown>>(app.inputSchema as never),
        _meta: { ui: { resourceUri: uri } },
      },
      async (args: Record<string, unknown>, ctx): Promise<CallToolResult> => {
        const result = await handlers.open(args ?? {}, { authInfo: ctx.http?.authInfo });
        if (typeof result?.text !== "string") {
          throw new Error(`to-mcp-app: the open handler of "${app.name}" must return { text, data? }.`);
        }
        return {
          content: [{ type: "text", text: result.text }],
          ...(result.data === undefined ? {} : { structuredContent: result.data }),
        };
      },
    );
  }
}

function loadManifest(dir: string): Manifest {
  const cached = manifests.get(dir);
  if (cached) return cached;
  const path = join(dir, MANIFEST_FILE);
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    throw new Error(`to-mcp-app: no ${MANIFEST_FILE} in ${dir}. Run the build with mcpApps() first.`);
  }
  const manifest = parseManifest(JSON.parse(raw));
  manifests.set(dir, manifest);
  return manifest;
}

function readView(file: string): Promise<string> {
  let view = views.get(file);
  if (!view) {
    view = readFile(file, "utf8");
    views.set(file, view);
    view.catch(() => views.delete(file));
  }
  return view;
}
