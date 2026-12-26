// registerApps(): each app in the build's manifest becomes an open tool and a View resource.
// The server reads the manifest, never the app configs (ADR 0004).

import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import {
  type AuthInfo,
  type CallToolResult,
  fromJsonSchema,
  type McpServer,
  type ServerContext,
} from "@modelcontextprotocol/server";
import { type Allow, type Forward, type GetUserId, registerBridge, resolveUser } from "../bridge/bridge.server.js";
import { type Limits, resolveLimits } from "../bridge/limits.server.js";
import { bridgeLog, type OnLog } from "../bridge/log.server.js";
import { checkServerUrl, printOrigins, sandboxOrigins } from "../direct/direct.server.js";
import { MANIFEST_FILE, type Manifest, parseManifest } from "../manifest/manifest.contract.js";
import { AuthRequired, type SecurityScheme, signInResult } from "../sign-in/sign-in.server.js";

export type OpenContext = {
  /** From the `getUserId` hook; `undefined` only when `registerApps` has none. */
  userId: string | undefined;
  authInfo: AuthInfo | undefined;
};

export type AppHandlers<Args extends Record<string, unknown> = Record<string, unknown>> = {
  /** Runs when the model opens the View. `text` goes to the model, `data` to the View's props. */
  open(args: Args, ctx: OpenContext): Promise<OpenResult> | OpenResult;
  /**
   * One handler per tool action, by prop name. Each runs on every call to its app-only tool, from any
   * client: authorize the user here, because the tool's visibility only hides it from the model.
   */
  actions?: Record<string, ActionHandler>;
  /** Makes the real API call for each request of the component that matches one of the app's routes. */
  forward?: Forward;
  /**
   * How each of the app's tools may be called, declared to the host: the open tool, each action by prop name, and
   * the bridge tool. It enforces nothing: check the token in the handlers, and throw `AuthRequired` to ask for one.
   */
  securitySchemes?: {
    open?: SecurityScheme[];
    actions?: Record<string, SecurityScheme[]>;
    bridge?: SecurityScheme[];
  };
};

export type ActionHandler = (args: Record<string, unknown>, ctx: ActionContext) => Promise<ActionResult> | ActionResult;

export type ActionContext = OpenContext;

/** `data` is merged into the component's props. */
export type ActionResult = { data?: Record<string, unknown> };

export type OpenResult = { text: string; data?: Record<string, unknown> };

export type RegisterAppsOptions = {
  /** The build folder: the `outDir` given to `mcpApps()`. */
  dir: string;
  apps: Record<string, AppHandlers>;
  /**
   * Names the user a call is for, from the MCP token's auth info: `ctx.userId` in every handler. A call it gives no user for
   * is refused: the open tool, every action and every bridged call. Return a real user id: the token's `clientId` names the AI host, not the user.
   */
  getUserId?: GetUserId;
  /** Runs before `forward` on every bridged request that matches a route. `false` refuses it: rate limits, scopes. */
  allow?: Allow;
  /** Caps and the time budget of each bridged call. Each one left out keeps its default: 1 MB, 96 KB, 20 s. */
  limits?: Partial<Limits>;
  /** Told about every bridged call: route id, method, status, latency and a hashed user id. */
  onLog?: OnLog;
  /** Keys the user id hash, so it matches across restarts and instances. Without it each process has its own key. */
  logSecret?: string;
  /**
   * The URL hosts connect to, exactly as you give it to them: each host's sandbox origin is a hash of it. Needed when
   * an app uses `network.direct`.
   */
  serverUrl?: string;
};

// Nothing is cached: the manifest is read on each registerApps call and a View on each
// resource read, so a rebuild into the same folder is served without a restart.
export function registerApps(server: McpServer, options: RegisterAppsOptions) {
  const dir = resolve(options.dir);
  const manifest = loadManifest(dir);
  const limits = resolveLimits(options.limits);
  const log = bridgeLog(options.onLog, options.logSecret);

  const names = new Set(manifest.apps.map((app) => app.name));
  for (const app of manifest.apps) {
    if (!options.apps[app.name]) {
      throw new Error(`to-mcp-app: the manifest has app "${app.name}" but registerApps has no handler for it.`);
    }
  }
  for (const app of manifest.apps) {
    const handlers = options.apps[app.name]?.actions ?? {};
    for (const { prop } of app.actions) {
      if (!Object.hasOwn(handlers, prop)) {
        throw new Error(
          `to-mcp-app: app "${app.name}" has the action "${prop}" but registerApps has no action handler for it.`,
        );
      }
    }
    const forward = options.apps[app.name]?.forward;
    if (app.routes.length && !forward) {
      throw new Error(`to-mcp-app: app "${app.name}" has routes but registerApps has no forward hook for it.`);
    }
    if (!app.routes.length && forward) {
      throw new Error(`to-mcp-app: registerApps has a forward hook for "${app.name}", which has no routes.`);
    }
    const known = new Set(app.actions.map((action) => action.prop));
    for (const prop of Object.keys(handlers)) {
      if (!known.has(prop)) {
        throw new Error(
          `to-mcp-app: registerApps has an action handler "${prop}" for "${app.name}", which is not in ${join(dir, MANIFEST_FILE)}.`,
        );
      }
    }
  }
  for (const app of manifest.apps) checkSchemes(app, options.apps[app.name]?.securitySchemes);
  for (const name of Object.keys(options.apps)) {
    if (!names.has(name)) {
      throw new Error(
        `to-mcp-app: registerApps has a handler for "${name}", which is not in ${join(dir, MANIFEST_FILE)}.`,
      );
    }
  }

  const direct = Object.fromEntries(manifest.apps.flatMap((app) => (app.direct ? [[app.name, app.direct]] : [])));
  const serverUrl = Object.keys(direct).length ? checkServerUrl(options.serverUrl, Object.keys(direct)) : undefined;
  if (serverUrl) printOrigins(serverUrl, direct);

  for (const app of manifest.apps) {
    const handlers = options.apps[app.name] as AppHandlers;
    const actionHandlers = handlers.actions ?? {};
    const uri = `ui://${app.name}/view.html`;
    const file = join(dir, app.html);

    // Direct fetch adds its origins to the CSP, and fixes Claude's sandbox origin so a CORS rule can name it.
    const ui =
      app.direct && serverUrl
        ? { csp: { connectDomains: app.direct }, domain: sandboxOrigins(serverUrl).claudeDomain }
        : { csp: {} };
    registerAppResource(server, app.name, uri, { mimeType: RESOURCE_MIME_TYPE }, async () => ({
      contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: await readFile(file, "utf8"), _meta: { ui } }],
    }));

    const schemes = handlers.securitySchemes;
    registerAppTool(
      server,
      app.name,
      {
        description: app.description,
        inputSchema: fromJsonSchema<Record<string, unknown>>(app.inputSchema as never),
        _meta: { ui: { resourceUri: uri }, ...declare(schemes?.open) },
      },
      signingIn(async (args, ctx) => {
        const result = await handlers.open(known(args, app.inputSchema), {
          userId: await resolveUser(options.getUserId, ctx.http?.authInfo),
          authInfo: ctx.http?.authInfo,
        });
        if (typeof result?.text !== "string") {
          throw new Error(`to-mcp-app: the open handler of "${app.name}" must return { text, data? }.`);
        }
        return {
          content: [{ type: "text", text: result.text }],
          ...(result.data === undefined ? {} : { structuredContent: result.data }),
        };
      }),
    );

    for (const { prop, tool, inputSchema } of app.actions) {
      const run = actionHandlers[prop] as ActionHandler;
      registerAppTool(
        server,
        tool,
        {
          description: `The ${prop} action of the ${app.name} View.`,
          inputSchema: fromJsonSchema<Record<string, unknown>>(inputSchema as never),
          _meta: { ui: { resourceUri: uri, visibility: ["app"] }, ...declare(schemes?.actions?.[prop]) },
        },
        signingIn(async (args, ctx) => {
          const result = await run(known(args, inputSchema), {
            userId: await resolveUser(options.getUserId, ctx.http?.authInfo),
            authInfo: ctx.http?.authInfo,
          });
          return {
            content: [{ type: "text", text: `${tool} done.` }],
            ...(result?.data === undefined ? {} : { structuredContent: result.data }),
          };
        }),
      );
    }

    if (handlers.forward)
      registerBridge(server, {
        app: app.name,
        routes: app.routes,
        uri,
        forward: handlers.forward,
        getUserId: options.getUserId,
        allow: options.allow,
        limits,
        log,
        securitySchemes: schemes?.bridge,
      });
  }
}

const declare = (securitySchemes: SecurityScheme[] | undefined) => (securitySchemes ? { securitySchemes } : {});

/** A handler that throws `AuthRequired` answers with the sign-in challenge; anything else it throws is the SDK's. */
function signingIn(run: (args: Record<string, unknown>, ctx: ServerContext) => Promise<CallToolResult>) {
  return async (args: Record<string, unknown>, ctx: ServerContext): Promise<CallToolResult> => {
    try {
      return await run(args, ctx);
    } catch (error) {
      if (error instanceof AuthRequired) return signInResult(error);
      throw error;
    }
  };
}

function checkSchemes(app: Manifest["apps"][number], schemes: AppHandlers["securitySchemes"]) {
  const of = `to-mcp-app: securitySchemes of app "${app.name}"`;
  for (const prop of Object.keys(schemes?.actions ?? {})) {
    if (!app.actions.some((action) => action.prop === prop)) throw new Error(`${of} name no action "${prop}".`);
  }
  if (schemes?.bridge && !app.routes.length) throw new Error(`${of} set the bridge tool, but the app has no routes.`);
  const lists = [schemes?.open, schemes?.bridge, ...Object.values(schemes?.actions ?? {})];
  if (lists.some((list) => list?.length === 0)) {
    throw new Error(`${of} have an empty list; leave it out, or say { type: "noauth" }.`);
  }
}

type Schema = { type?: unknown; properties?: Record<string, Schema>; items?: Schema; additionalProperties?: unknown };

/**
 * Drops the keys a schema does not list inside plain objects and arrays, so a handler mostly sees what its type says.
 * It is a convenience, not a guard: it follows only `properties` and `items`, so keys inside unions, intersections,
 * records and nullable objects pass through. A schema that allows additional properties (a zod catchall) keeps them.
 */
function known(args: Record<string, unknown> | undefined, schema: Record<string, unknown>): Record<string, unknown> {
  return (strip(args ?? {}, schema as Schema) as Record<string, unknown>) ?? {};
}

function strip(value: unknown, schema: Schema): unknown {
  if (Array.isArray(value)) return schema.items ? value.map((item) => strip(item, schema.items as Schema)) : value;
  if (typeof value !== "object" || value === null || typeof schema.properties !== "object") return value;
  const properties = schema.properties;
  const open = schema.additionalProperties !== undefined && schema.additionalProperties !== false;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => open || Object.hasOwn(properties, key))
      .map(([key, item]) => [key, Object.hasOwn(properties, key) ? strip(item, properties[key] as Schema) : item]),
  );
}

function loadManifest(dir: string): Manifest {
  const path = join(dir, MANIFEST_FILE);
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    throw new Error(`to-mcp-app: no ${MANIFEST_FILE} in ${dir}. Run the build with mcpApps() first.`);
  }
  return parseManifest(JSON.parse(raw));
}
