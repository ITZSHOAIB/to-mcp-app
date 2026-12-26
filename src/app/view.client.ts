// createView(): what a View does, whatever framework renders it (ADR 0017): it connects to the host, turns the
// open tool's data into props, runs the actions and words the alerts. A framework's layer renders `state()`.
import { App, PostMessageTransport } from "@modelcontextprotocol/ext-apps";
import type { Bridge } from "../bridge/bridge.client.js";
import { actionToolName } from "../manifest/manifest.contract.js";
import { applyHostTheme } from "../theme/theme.client.js";
import { ActionError, type AppDefinition, isToolAction } from "./app.contract.js";

/** What to render: nothing yet, an alert in place of the component, or the component. */
export type ViewState =
  | null
  | { status: "alert"; alert: string }
  | {
      status: "open";
      host: App;
      /** The component's props, its actions' callbacks included. */
      props: object;
      /** The last action's failure, shown beside the component. */
      actionAlert: string | null;
    };

export type View = {
  /** The same object until something changes. */
  state(): ViewState;
  /** Calls `listener` after each change; returns how to stop. */
  subscribe(listener: () => void): () => void;
};

type Connection = { bridge?: Bridge; host?: App; transport?: Parameters<App["connect"]>[0] };

/** Connects at once. `bridge` is there for an app with routes; `host` and `transport` are for tests. */
export function createView({ config }: AppDefinition, { bridge, host, transport }: Connection = {}): View {
  const app =
    host ??
    new App(
      { name: config.name, version: "0.0.0" },
      config.displayModes ? { availableDisplayModes: config.displayModes } : {},
      { autoResize: true },
    );
  const listeners = new Set<() => void>();
  let now = {
    connected: false,
    connectAlert: null as string | null,
    openAlert: null as string | null,
    actionAlert: null as string | null,
    props: null as object | null,
  };
  let state: ViewState = null;

  function update(change: Partial<typeof now>) {
    const next = { ...now, ...change };
    if ((Object.keys(next) as (keyof typeof next)[]).every((key) => next[key] === now[key])) return;
    now = next;
    state = render();
    for (const listener of listeners) listener();
  }

  function render(): ViewState {
    const alert = now.connectAlert ?? now.openAlert;
    if (alert !== null) return { status: "alert", alert };
    if (!now.connected || !now.props) return null;
    return {
      status: "open",
      host: app,
      props: { ...now.props, ...callbacks },
      actionAlert: config.actionErrors === false ? null : now.actionAlert,
    };
  }

  // Each action replaces its callback prop. A tool action's result data is merged into the props;
  // a conversation action sends its context first and waits for the host, then its message. The callback
  // rejects when its action did not work.
  const callbacks = Object.fromEntries(
    Object.entries(config.actions ?? {}).map(([prop, action]) => {
      const act = isToolAction(action)
        ? async (...callbackArgs: unknown[]) => {
            const tool = actionToolName(config.name, prop);
            const result = await app.callServerTool({ name: tool, arguments: action.args(...callbackArgs) });
            if (result.isError) {
              throw new ActionError(textOf(result.content) || "the server refused the call", "refused");
            }
            update({ props: { ...now.props, ...(result.structuredContent as object | undefined) } });
          }
        : async (...callbackArgs: unknown[]) => {
            const { context, message } = action(...callbackArgs);
            if (context !== undefined) await app.updateModelContext({ content: [{ type: "text", text: context }] });
            if (message === undefined) return;
            const result = await app.sendMessage({ role: "user", content: [{ type: "text", text: message }] });
            if (result.isError) throw new ActionError("the host refused the message", "refused");
          };
      const callback = async (...callbackArgs: unknown[]) => {
        try {
          await act(...callbackArgs);
          update({ actionAlert: null });
        } catch (thrown) {
          const failure = actionFailure(thrown);
          update({ actionAlert: `The ${prop} action failed: ${failure.message}` });
          throw failure;
        }
      };
      return [prop, callback];
    }),
  );

  // Set before connecting, so the first result cannot be missed.
  app.ontoolresult = (result) => {
    // A refused or failed open tool, as when it asks for sign-in: its text is the only thing to show.
    if (result.isError) {
      update({ props: null, openAlert: textOf(result.content) || `The ${config.name} tool failed.` });
      return;
    }
    try {
      update({ props: config.props(result.structuredContent ?? {}), openAlert: null });
    } catch (thrown) {
      const why = (thrown as Error).message ?? String(thrown);
      update({ openAlert: `The ${config.name} app's props function failed on the open tool's data: ${why}` });
    }
  };

  async function connect() {
    try {
      await app.connect(transport ?? new PostMessageTransport(window.parent, window.parent));
    } catch (thrown) {
      const why = thrown instanceof Error ? thrown.message : "Failed to connect";
      update({ connectAlert: `Could not connect to the host: ${why}` });
      return;
    }
    if (config.theme !== false) applyHostTheme(app);
    bridge?.connect(app);
    update({ connected: true });
  }
  void connect();

  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * A JSON-RPC error answer has a numeric code; a timeout or a lost connection does not. A `DOMException` has one too,
 * but it comes from this side: a message that could not be posted. It may belong to the parent frame's realm, where
 * `instanceof` misses it.
 */
function actionFailure(thrown: unknown): ActionError {
  if (thrown instanceof ActionError) return thrown;
  const { message, code } = (thrown ?? {}) as { message?: string; code?: unknown };
  return new ActionError(
    message ?? String(thrown),
    typeof code === "number" && Object.prototype.toString.call(thrown) !== "[object DOMException]"
      ? "refused"
      : "failed",
    { cause: thrown },
  );
}

function textOf(content: unknown): string {
  return Array.isArray(content)
    ? content
        .map((block) => (block?.type === "text" ? block.text : ""))
        .join(" ")
        .trim()
    : "";
}
