// mcpApps(): builds every `*.app.tsx` into one self-contained View and writes the manifest.
// App configs are loaded in Node to read their config, then each is built for the browser
// in its own build with the user's own plugins, aliases and CSS pipeline (ADR 0004, 0005).
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { glob } from "tinyglobby";
import {
  build,
  type InlineConfig,
  loadConfigFromFile,
  mergeConfig,
  normalizePath,
  type Plugin,
  type PluginOption,
  type ResolvedConfig,
  runnerImport,
  type UserConfig,
} from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { z } from "zod";
import { type AppDefinition, isAppDefinition, isToolAction } from "../app/app.contract.js";
import { fixInterceptors } from "../bridge/interceptors.build.js";
import {
  actionToolName,
  MANIFEST_FILE,
  MANIFEST_VERSION,
  type Manifest,
  type ManifestApp,
} from "./manifest.contract.js";

export type McpAppsOptions = {
  /** Glob of app config files, relative to the Vite root. */
  apps: string | string[];
  /** Where the Views and `manifest.json` go, relative to the Vite root. */
  outDir: string;
};

const NAME = "to-mcp-app";
const STUB = "\0to-mcp-app:stub";
// Set while this plugin runs nested builds, so the copy a config file creates stays inert.
const NESTED = "TO_MCP_APP_NESTED";

// The View runtime's modules, found from this file: .js once published, .ts or .tsx when run from source.
const runtimeFile = (path: string) =>
  [".js", ".ts", ".tsx"]
    .map((ext) => fileURLToPath(new URL(`${path}${ext}`, import.meta.url)))
    .find((file) => existsSync(file));
const RUNTIME = runtimeFile("../app/app.client");
const BRIDGE = runtimeFile("../bridge/bridge.client");

export function mcpApps(options: McpAppsOptions): Plugin {
  if (process.env[NESTED]) return { name: `${NAME}:nested` };

  let userConfig: UserConfig;
  let config: ResolvedConfig;

  return {
    name: NAME,
    apply: "build",
    config(user) {
      userConfig = user;
      // The outer build produces nothing itself; the Views come from the nested builds.
      return { build: { write: false, emptyOutDir: false, rollupOptions: { input: { [NAME]: STUB } } } };
    },
    configResolved(resolved) {
      config = resolved;
    },
    resolveId: (id) => (id === STUB ? STUB : undefined),
    load: (id) => (id === STUB ? "export {}" : undefined),
    async closeBundle() {
      await buildApps(options, config, await nestedBase(userConfig, config));
    },
  };
}

async function buildApps(options: McpAppsOptions, config: ResolvedConfig, base: InlineConfig) {
  const root = config.root;
  const files = await glob(options.apps, { cwd: root, absolute: true });
  if (!files.length) throw new Error(`${NAME}: no app configs match ${JSON.stringify(options.apps)} in ${root}.`);

  const outDir = resolve(root, options.outDir);
  const loading = await withConfigFile(base, config);
  const apps: { file: string; app: AppDefinition }[] = [];
  for (const file of files.sort()) apps.push({ file, app: await loadApp(file, root, loading) });

  const seen = new Map<string, string>();
  for (const { file, app } of apps) {
    const other = seen.get(app.config.name);
    if (other) throw new Error(`${NAME}: ${rel(root, file)} and ${other} both name their app "${app.config.name}".`);
    seen.set(app.config.name, rel(root, file));
  }

  // Build every View before touching outDir, so a failed build leaves the previous one intact.
  const views: { app: AppDefinition; entry: ManifestApp; html: string }[] = [];
  for (const { file, app } of apps) {
    const entry = manifestEntryOf(app, rel(root, file));
    views.push({ app, entry, html: await buildView(file, entry, root, base) });
  }

  await mkdir(outDir, { recursive: true });
  await removePreviousOutput(outDir);
  const manifest: Manifest = { version: MANIFEST_VERSION, apps: [] };
  for (const { app, entry, html } of views) {
    await writeFile(join(outDir, `${app.config.name}.html`), html);
    manifest.apps.push(entry);
  }
  await writeFile(join(outDir, MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`);
}

/** Deletes only the Views the previous manifest lists, so other files in the folder are never touched. */
async function removePreviousOutput(outDir: string) {
  let previous: { apps?: { html?: unknown }[] };
  try {
    previous = JSON.parse(await readFile(join(outDir, MANIFEST_FILE), "utf8"));
  } catch {
    return;
  }
  for (const app of Array.isArray(previous.apps) ? previous.apps : []) {
    if (typeof app?.html === "string" && /^[\w-][\w.-]*\.html$/.test(app.html)) {
      await rm(join(outDir, app.html), { force: true });
    }
  }
}

/** The manifest entry of an app; a schema that cannot be written as JSON Schema fails naming the app's file. */
function manifestEntryOf(app: AppDefinition, file: string): ManifestApp {
  try {
    return manifestEntry(app);
  } catch (error) {
    throw new Error(
      `${NAME}: ${file} has an input schema that cannot go in the manifest: ${(error as Error).message}`,
      {
        cause: error,
      },
    );
  }
}

function manifestEntry(app: AppDefinition): ManifestApp {
  return {
    name: app.config.name,
    description: app.config.description,
    html: `${app.config.name}.html`,
    inputSchema: app.config.input
      ? (z.toJSONSchema(app.config.input, { io: "input" }) as Record<string, unknown>)
      : { type: "object", properties: {} },
    // Only tool actions reach the server; message and context actions are the host's.
    actions: Object.entries(app.config.actions ?? {}).flatMap(([prop, action]) =>
      isToolAction(action)
        ? [
            {
              prop,
              tool: actionToolName(app.config.name, prop),
              inputSchema: z.toJSONSchema(action.tool.input, { io: "input" }) as Record<string, unknown>,
            },
          ]
        : [],
    ),
    routes: (app.config.network?.routes ?? []).map(({ route, query, write }) => ({
      route,
      ...(query ? { query } : {}),
      ...(write ? { write } : {}),
    })),
    ...(app.config.network?.direct?.length ? { direct: app.config.network.direct } : {}),
  };
}

const STYLE = /\.(css|less|sass|scss|styl|stylus|pcss|postcss|sss)(\?.*)?$/;
const EMPTY_STYLE = "\0to-mcp-app:style";

/** Reading a config needs no styles: stylesheets load as empty modules (CSS modules echo the class name). */
const stylesAsEmpty: Plugin = {
  name: `${NAME}:styles-as-empty`,
  enforce: "pre",
  resolveId: (id) => (STYLE.test(id) ? `${EMPTY_STYLE}${id.includes(".module.") ? ":module" : ""}` : undefined),
  load: (id) => {
    if (!id.startsWith(EMPTY_STYLE)) return undefined;
    return id.endsWith(":module")
      ? "export default new Proxy({}, { get: (_, key) => String(key) });"
      : "export default {};";
  },
};

async function loadApp(file: string, root: string, base: InlineConfig): Promise<AppDefinition> {
  let loaded: { default?: unknown };
  try {
    const config = mergeConfig(base, { plugins: [stylesAsEmpty] });
    loaded = await nested(() => runnerImport<{ default?: unknown }>(file, config)).then((r) => r.module);
  } catch (error) {
    const message = (error as Error).message;
    const browserOnly = /\b(window|document|navigator|localStorage|sessionStorage|self)\b.*not defined/i.test(message);
    throw new Error(
      `${NAME}: could not load ${rel(root, file)}: ${message}` +
        (browserOnly
          ? "\nThe build imports each app config in Node to read its config, so the config and the components it " +
            "imports must not touch window or document when they load. Move that code into an effect or an event handler."
          : ""),
      { cause: error },
    );
  }
  if (!isAppDefinition(loaded.default)) {
    throw new Error(`${NAME}: ${rel(root, file)} must export default toMcpApp(Component, config).`);
  }
  return loaded.default;
}

async function buildView(file: string, app: ManifestApp, root: string, base: InlineConfig): Promise<string> {
  if (!RUNTIME || !BRIDGE) throw new Error(`${NAME}: the View runtime is missing from the installed package.`);
  const { name } = app;
  const bridged = app.routes.length > 0;
  // Real files under node_modules/.to-mcp-app, like Vite's own cache, so every plugin sees ordinary paths.
  const work = join(root, "node_modules", ".to-mcp-app", name);
  await mkdir(work, { recursive: true });
  const entry = join(work, "entry.tsx");
  const page = join(work, "index.html");
  // Imports are evaluated in order, so the bridge patches fetch and XMLHttpRequest from a module of its
  // own, imported first: the app's modules may take hold of them as they load (ADR 0008).
  if (bridged) {
    await writeFile(
      join(work, "bridge.ts"),
      `import { installBridge } from ${JSON.stringify(normalizePath(BRIDGE))};\n` +
        `export const bridge = installBridge(${JSON.stringify(name)}, ${JSON.stringify(app.direct ?? [])});\n`,
    );
  }
  await writeFile(
    entry,
    (bridged ? 'import { bridge } from "./bridge.ts";\n' : "") +
      `import { mountApp } from ${JSON.stringify(normalizePath(RUNTIME))};\n` +
      `import app from ${JSON.stringify(normalizePath(file))};\n` +
      `mountApp(app${bridged ? ", bridge" : ""});\n`,
  );
  await writeFile(
    page,
    '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="UTF-8" />\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n' +
      `<title>${name}</title>\n</head>\n<body>\n<div id="root"></div>\n` +
      '<script type="module" src="./entry.tsx"></script>\n</body>\n</html>\n',
  );

  const output = await nested(() =>
    build(
      mergeConfig(base, {
        // Only a bridged View holds the interceptor library, so only its build has source to fix.
        plugins: [...(bridged ? [fixInterceptors()] : []), viteSingleFile()],
        build: { write: false, emptyOutDir: false, modulePreload: false, rollupOptions: { input: page } },
      }),
    ),
  );
  const chunks = (Array.isArray(output) ? output : [output]).flatMap((o) => ("output" in o ? o.output : []));
  const html = chunks.find((chunk) => chunk.type === "asset" && chunk.fileName.endsWith(".html"));
  if (html?.type !== "asset") throw new Error(`${NAME}: building ${rel(root, file)} produced no HTML.`);
  return String(html.source);
}

/** The user's own config for nested builds, without this plugin. */
async function nestedBase(user: UserConfig, config: ResolvedConfig): Promise<InlineConfig> {
  const shared = { root: config.root, mode: config.mode, logLevel: config.logLevel };
  if (config.configFile) return { ...shared, configFile: config.configFile };
  const plugins = (await flatten(user.plugins)).filter((p) => p.name !== NAME);
  return { ...user, ...shared, configFile: false, plugins };
}

/** `runnerImport` reads no config file, so the file's aliases and plugins are merged in by hand. */
async function withConfigFile(base: InlineConfig, config: ResolvedConfig): Promise<InlineConfig> {
  if (!config.configFile) return base;
  const env = { command: "build" as const, mode: config.mode };
  const loaded = await nested(() => loadConfigFromFile(env, config.configFile, config.root, config.logLevel));
  return mergeConfig(loaded?.config ?? {}, base);
}

async function flatten(option: PluginOption | undefined): Promise<Plugin[]> {
  const value = await option;
  if (!value) return [];
  if (Array.isArray(value)) return (await Promise.all(value.map(flatten))).flat();
  return [value as Plugin];
}

async function nested<T>(run: () => Promise<T>): Promise<T> {
  process.env[NESTED] = "1";
  try {
    return await run();
  } finally {
    delete process.env[NESTED];
  }
}

const rel = (root: string, file: string) => normalizePath(relative(root, file));
