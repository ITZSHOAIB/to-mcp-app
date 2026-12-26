// mountApp(): runs an app definition as a View. The build's generated entry calls it;
// app configs never do.
import { useApp } from "@modelcontextprotocol/ext-apps/react";
import { Fragment, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Bridge } from "../bridge/bridge.client.js";
import { actionToolName } from "../manifest/manifest.contract.js";
import { useHostTheme } from "../theme/theme.client.js";
import { ActionError, type AppDefinition, isToolAction } from "./app.contract.js";
import { HostContext } from "./host.client.js";

/** `bridge` comes from the entry of an app with routes, installed there before the app's modules loaded. */
export function mountApp(app: AppDefinition, bridge?: Bridge) {
  const root = document.getElementById("root") ?? document.body.appendChild(document.createElement("div"));
  createRoot(root).render(<View app={app} bridge={bridge} />);
}

function View({ app: { component: Component, config }, bridge }: { app: AppDefinition; bridge?: Bridge }) {
  const [props, setProps] = useState<object | null>(null);
  const [propsError, setPropsError] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { app: host, error } = useApp({
    appInfo: { name: config.name, version: "0.0.0" },
    capabilities: config.displayModes ? { availableDisplayModes: config.displayModes } : {},
    onAppCreated: (created) => {
      created.ontoolresult = (result) => {
        // A refused or failed open tool, as when it asks for sign-in: its text is the only thing to show.
        if (result.isError) {
          setProps(null);
          setPropsError(null);
          setOpenError(textOf(result.content) || `The ${config.name} tool failed.`);
          return;
        }
        setOpenError(null);
        try {
          setProps(config.props(result.structuredContent ?? {}));
          setPropsError(null);
        } catch (thrown) {
          setPropsError((thrown as Error).message ?? String(thrown));
        }
      };
    },
  });
  useHostTheme(host, config.theme !== false);
  useEffect(() => {
    if (host) bridge?.connect(host);
  }, [host, bridge]);

  // Each action replaces its callback prop. A tool action's result data is merged into the props;
  // a conversation action sends its context first and waits for the host, then its message. The callback
  // rejects when its action did not work.
  const callbacks = useMemo(() => {
    const run =
      (prop: string, act: (...callbackArgs: unknown[]) => Promise<void>) =>
      async (...callbackArgs: unknown[]) => {
        try {
          await act(...callbackArgs);
          setActionError(null);
        } catch (thrown) {
          const failure = actionFailure(thrown);
          setActionError(`The ${prop} action failed: ${failure.message}`);
          throw failure;
        }
      };
    const entries = Object.entries(config.actions ?? {}).map(([prop, action]) => {
      if (!isToolAction(action)) {
        return [
          prop,
          run(prop, async (...callbackArgs) => {
            const { context, message } = action(...callbackArgs);
            if (context !== undefined) await host?.updateModelContext({ content: [{ type: "text", text: context }] });
            if (message === undefined) return;
            const result = await host?.sendMessage({ role: "user", content: [{ type: "text", text: message }] });
            if (result?.isError) throw new ActionError("the host refused the message", "refused");
          }),
        ] as const;
      }
      const tool = actionToolName(config.name, prop);
      return [
        prop,
        run(prop, async (...callbackArgs) => {
          const result = await host?.callServerTool({ name: tool, arguments: action.args(...callbackArgs) });
          if (result?.isError) {
            throw new ActionError(textOf(result.content) || "the server refused the call", "refused");
          }
          setProps((current) => ({ ...current, ...(result?.structuredContent as object | undefined) }));
        }),
      ] as const;
    });
    return Object.fromEntries(entries);
  }, [config, host]);

  if (error) return <p role="alert">Could not connect to the host: {error.message}</p>;
  if (openError) return <p role="alert">{openError}</p>;
  if (propsError) {
    return (
      <p role="alert">
        The {config.name} app's props function failed on the open tool's data: {propsError}
      </p>
    );
  }
  if (!host || !props) return null;
  const Wrapper = config.wrapper ?? Fragment;
  return (
    <>
      {actionError && config.actionErrors !== false && <p role="alert">{actionError}</p>}
      <HostContext.Provider value={host}>
        <Wrapper>
          <Component {...props} {...callbacks} />
        </Wrapper>
      </HostContext.Provider>
    </>
  );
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
