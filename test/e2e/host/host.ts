// A minimal MCP Apps host for end-to-end tests: loads a View into a sandboxed iframe,
// connects it with the official AppBridge, and sends it the open tool's result.
// It starts in light theme; setHostTheme() switches it the way a host's toggle would.
import { AppBridge, type McpUiHostContext, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";
import type { CallToolResult } from "@modelcontextprotocol/server";
import { HOST_COLORS } from "./colors.js";

type Theme = "light" | "dark";
// The SDK types list every host variable; a host sends the ones it has.
type Variables = NonNullable<NonNullable<McpUiHostContext["styles"]>["variables"]>;

declare global {
  interface Window {
    showApp(html: string, result: CallToolResult): Promise<void>;
    /** Provided by the test through Playwright: forwards the View's tool calls to the MCP server. */
    hostCallTool(params: { name: string; arguments?: Record<string, unknown> }): Promise<CallToolResult>;
    setHostTheme(theme: Theme): void;
  }
}

const contextFor = (theme: Theme): McpUiHostContext => ({
  theme,
  styles: {
    variables: {
      "--color-background-primary": HOST_COLORS[theme].background,
      "--color-text-primary": HOST_COLORS[theme].text,
    } as Variables,
  },
});

let bridge: AppBridge | undefined;

window.showApp = async (html, result) => {
  const iframe = document.createElement("iframe");
  iframe.title = "View";
  iframe.sandbox.add("allow-scripts");
  document.body.append(iframe);
  const view = iframe.contentWindow as Window;

  bridge = new AppBridge(
    null,
    { name: "to-mcp-app-test-host", version: "0.0.0" },
    { serverTools: {} },
    { hostContext: contextFor("light") },
  );
  const initialized = new Promise<void>((resolve) => {
    if (bridge) bridge.oninitialized = () => resolve();
  });
  bridge.oncalltool = (params) => window.hostCallTool(params);
  await bridge.connect(new PostMessageTransport(view, view));
  iframe.srcdoc = html;

  await initialized;
  await bridge.sendToolInput({ arguments: {} });
  await bridge.sendToolResult(result);
};

window.setHostTheme = (theme) => bridge?.setHostContext(contextFor(theme));
