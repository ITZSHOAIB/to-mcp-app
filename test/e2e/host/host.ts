// A minimal MCP Apps host for end-to-end tests: loads a View into a sandboxed iframe,
// connects it with the official AppBridge, and sends it the open tool's result.
import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";
import type { CallToolResult } from "@modelcontextprotocol/server";

declare global {
  interface Window {
    showApp(html: string, result: CallToolResult): Promise<void>;
    /** Provided by the test through Playwright: forwards the View's tool calls to the MCP server. */
    hostCallTool(params: { name: string; arguments?: Record<string, unknown> }): Promise<CallToolResult>;
  }
}

window.showApp = async (html, result) => {
  const iframe = document.createElement("iframe");
  iframe.title = "View";
  iframe.sandbox.add("allow-scripts");
  document.body.append(iframe);
  const view = iframe.contentWindow as Window;

  const bridge = new AppBridge(null, { name: "to-mcp-app-test-host", version: "0.0.0" }, { serverTools: {} });
  const initialized = new Promise<void>((resolve) => {
    bridge.oninitialized = () => resolve();
  });
  bridge.oncalltool = (params) => window.hostCallTool(params);
  await bridge.connect(new PostMessageTransport(view, view));
  iframe.srcdoc = html;

  await initialized;
  await bridge.sendToolInput({ arguments: {} });
  await bridge.sendToolResult(result);
};
