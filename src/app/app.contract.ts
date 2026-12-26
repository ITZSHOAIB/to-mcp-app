// defineApp(): describes an app, whatever its framework; each framework's toMcpApp() adds its own component types
// (ADR 0017). It only returns a definition and never touches the DOM,
// so the build can import an app config in Node to write the manifest (ADR 0004).
import type { input as ZodInput, ZodObject } from "zod";
import type { BridgeRoute } from "../bridge/bridge.contract.js";
import { isDirectOrigin } from "../direct/direct.contract.js";

export type DisplayMode = (typeof DISPLAY_MODES)[number];
const DISPLAY_MODES = ["inline", "fullscreen", "pip"] as const;

/** The names of the props that are callbacks. */
export type CallbackProps<P> = {
  [K in keyof P]-?: NonNullable<P[K]> extends (...args: never[]) => unknown ? K : never;
}[keyof P] &
  string;

export type AppConfig<P, D, A extends string = string, I extends ZodObject = ZodObject, Wrapper = unknown> = {
  /** App name in snake_case. Also the open tool's name. */
  name: string;
  /** Tells the model when to open this View. */
  description: string;
  /**
   * The shape of the open tool's arguments. The server reads it as JSON Schema from the manifest: it refuses wrong
   * types, values outside an enum, missing required keys and broken lengths or patterns, and drops keys the schema does
   * not list inside plain objects and arrays. Keys inside unions, intersections, records and nullable objects are
   * passed through, and refinements and transforms are not run: check those in the `open` handler, and never spread
   * the arguments into another request.
   */
  input?: I;
  /** Turns the open tool's `data` into the component's props. */
  props: (data: D) => Omit<P, A>;
  /** Callback props of the component, each wired to an app-only tool or the conversation. Not part of `props`. */
  actions?: { [Prop in A]: ToolAction | ConversationAction };
  /** Providers the component needs (store, query client, memory router). Wraps it inside the View. */
  wrapper?: Wrapper;
  network?: {
    /**
     * The component's own `fetch` and XHR calls to these routes reach the server's `forward` hook. A same-origin
     * request that matches no route fails the way a network error does.
     */
    routes?: BridgeRoute[];
    /**
     * Exact https origins the View may fetch itself (direct fetch), for public, credential-free data. Each goes into
     * the View's CSP, and its upstream must allow the host's sandbox origin through CORS. Needs `serverUrl` on the server.
     */
    direct?: string[];
  };
  /**
   * The display modes the component works in, declared to the host. A host may offer `fullscreen` or `pip` only to an
   * app that lists them. The component asks for one with `useHost()?.requestDisplayMode({ mode })`.
   */
  displayModes?: DisplayMode[];
  /**
   * `false` hides the View's own message about a failed action, for a component that shows its own: an action's
   * callback rejects with an `ActionError` when it did not work.
   */
  actionErrors?: false;
  /** `false` keeps the component's own styles: no host theme, shadcn variables or host fonts. */
  theme?: false;
};

/** Calls the app-only tool `<app>__<prop>`; its result's `data` is merged into the props. */
export type ToolAction = {
  tool: {
    /** The shape of the tool's arguments, enforced as for the open tool's `input`: refinements and transforms are not run. */
    input: ZodObject;
  };
  /** Turns the callback's arguments into the tool's arguments. */
  // biome-ignore lint/suspicious/noExplicitAny: the callback's own parameter types are the author's.
  args: (...callbackArgs: any[]) => Record<string, unknown>;
};

/**
 * Turns the callback's arguments into what the View sends to the conversation. `context` replaces what the
 * model knows about the View and is sent first; `message` is then posted as the user.
 */
// biome-ignore lint/suspicious/noExplicitAny: the callback's own parameter types are the author's.
export type ConversationAction = (...callbackArgs: any[]) => ConversationUpdate;

export type ConversationUpdate = { context: string; message?: string } | { context?: string; message: string };

/**
 * What an action's callback rejects with. `refused`: the host or the server answered with an error, which is the
 * message. `failed`: no answer came back, or the call could not be made; it may have run.
 */
export class ActionError extends Error {
  override readonly name = "ActionError";
  constructor(
    message: string,
    readonly reason: "refused" | "failed",
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

export function isToolAction(action: unknown): action is ToolAction {
  return typeof action === "object" && action !== null && "tool" in action;
}

// biome-ignore lint/suspicious/noExplicitAny: the defaults let any app's definition stand in for "some app".
export type AppDefinition<P = any, D = any, Input = Record<string, unknown>, Component = unknown, Wrapper = unknown> = {
  readonly [APP]: true;
  /** Type only: what the open tool's arguments look like, so a server can type its `open` handler. */
  readonly [INPUT]?: Input;
  readonly component: Component;
  // biome-ignore lint/suspicious/noExplicitAny: any set of action names.
  readonly config: AppConfig<P, D, any, ZodObject, Wrapper>;
};

declare const INPUT: unique symbol;
const APP: unique symbol = Symbol.for("to-mcp-app.app") as never;
const APP_NAME = /^[a-z][a-z0-9_]*$/;
const ACTION_PROP = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** The arguments of an app's open tool, from its `input` schema: `AppHandlers<OpenArgs<typeof app>>`. */
// biome-ignore lint/suspicious/noExplicitAny: any app definition.
export type OpenArgs<App extends AppDefinition<any, any, any>> = NonNullable<App[typeof INPUT]>;

export function defineApp<P, D, A extends string, I extends ZodObject, Component, Wrapper>(
  component: Component,
  config: AppConfig<P, D, A, I, Wrapper>,
): AppDefinition<P, D, ZodInput<I>, Component, Wrapper> {
  if (!APP_NAME.test(config.name)) {
    throw new Error(`to-mcp-app: app name "${config.name}" must be snake_case, like "order_list".`);
  }
  if (!config.description?.trim()) {
    throw new Error(`to-mcp-app: app "${config.name}" needs a description; it tells the model when to open the View.`);
  }
  for (const [prop, action] of Object.entries(config.actions ?? {})) {
    if (typeof action !== "function" && !isToolAction(action)) {
      throw new Error(
        `to-mcp-app: action "${prop}" of app "${config.name}" must be a tool action ({ tool, args }) or a function that returns a message or context.`,
      );
    }
    if (!ACTION_PROP.test(prop)) {
      throw new Error(
        `to-mcp-app: action "${prop}" of app "${config.name}" must be a plain prop name; it becomes part of a tool name.`,
      );
    }
  }
  const modes: unknown = config.displayModes;
  if (modes !== undefined && !(Array.isArray(modes) && modes.length && modes.every((m) => DISPLAY_MODES.includes(m)))) {
    throw new Error(
      `to-mcp-app: displayModes of app "${config.name}" is ${JSON.stringify(modes)}; list one or more of ${DISPLAY_MODES.join(", ")}.`,
    );
  }
  for (const origin of config.network?.direct ?? []) {
    if (!isDirectOrigin(origin)) {
      throw new Error(
        `to-mcp-app: network.direct of app "${config.name}" lists ${JSON.stringify(origin)}; give an exact https origin, like "https://cdn.example.com".`,
      );
    }
  }
  return { [APP]: true, component, config };
}

export function isAppDefinition(value: unknown): value is AppDefinition {
  return typeof value === "object" && value !== null && (value as Record<symbol, unknown>)[APP] === true;
}
