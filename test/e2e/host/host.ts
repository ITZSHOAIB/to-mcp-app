// A minimal MCP Apps host for end-to-end tests: loads a View from its URL (or as srcdoc) into a sandboxed iframe,
// connects it with the official AppBridge, and sends it the open tool's result.
// It starts in light theme; setHostTheme() switches it the way a host's toggle would.
// Messages and model context updates land in conversation, in the order the host finishes them.
import { AppBridge, type McpUiHostContext, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";
import type { CallToolResult } from "@modelcontextprotocol/server";
import { HOST_COLORS } from "./colors.js";

type Theme = "light" | "dark";
// The SDK types list every host variable; a host sends the ones it has.
type Variables = NonNullable<NonNullable<McpUiHostContext["styles"]>["variables"]>;

declare global {
  interface Window {
    showApp(view: { src?: string; srcdoc?: string }, result: CallToolResult): Promise<void>;
    /** Provided by the test through Playwright: forwards the View's tool calls to the MCP server. */
    hostCallTool(params: { name: string; arguments?: Record<string, unknown> }, id: number): Promise<CallToolResult>;
    /** Provided by the test too: cancels the call with that id, as the View's cancellation asks. */
    hostCancelTool(id: number): Promise<void>;
    setHostTheme(theme: Theme): void;
    /** What the View sent to the conversation, in order. */
    conversation: { kind: "context" | "message"; text: string }[];
    /** Set by a test to make the next model context updates fail. */
    failContext?: boolean;
    /** Set by a test to make the host refuse the next messages. */
    refuseMessages?: boolean;
    /** What the View asked the host to do, in order. */
    requests: string[];
    /** The capabilities the View declared when it connected. */
    viewCapabilities(): unknown;
  }
}

const contextFor = (theme: Theme): McpUiHostContext => ({
  theme,
  locale: "en-GB",
  displayMode: "inline",
  availableDisplayModes: ["inline", "fullscreen"],
  safeAreaInsets: { top: 8, right: 0, bottom: 0, left: 0 },
  styles: {
    variables: {
      "--color-background-primary": HOST_COLORS[theme].background,
      "--color-text-primary": HOST_COLORS[theme].text,
    } as Variables,
  },
});

let bridge: AppBridge | undefined;
window.conversation = [];
window.requests = [];
window.viewCapabilities = () => bridge?.getAppCapabilities();

const textOf = (content: { type: string; text?: string }[] = []) =>
  content.map((block) => (block.type === "text" ? block.text : "")).join("");

let calls = 0;

window.showApp = async ({ src, srcdoc }, result) => {
  const iframe = document.createElement("iframe");
  iframe.title = "View";
  // As the reference host (modelcontextprotocol/ext-apps basic-host) sets it: a component's own <form> must submit.
  iframe.sandbox.add("allow-scripts", "allow-same-origin", "allow-forms");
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
  bridge.oncalltool = (params, extra) => {
    const id = ++calls;
    extra.mcpReq.signal.addEventListener("abort", () => void window.hostCancelTool(id));
    return window.hostCallTool(params, id);
  };
  // Context is answered late, so a View that does not wait for it would see its message land first.
  bridge.onupdatemodelcontext = async (params) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    if (window.failContext) throw new Error("the host refused the context");
    window.conversation.push({ kind: "context", text: textOf(params.content) });
    return {};
  };
  bridge.onmessage = async (params) => {
    if (window.refuseMessages) return { isError: true };
    window.conversation.push({ kind: "message", text: textOf(params.content) });
    return {};
  };
  bridge.onrequestdisplaymode = async ({ mode }) => {
    window.requests.push(`display ${mode}`);
    bridge?.setHostContext({ ...contextFor("light"), displayMode: mode });
    return { mode };
  };
  bridge.onopenlink = async ({ url }) => {
    window.requests.push(`link ${url}`);
    return {};
  };
  bridge.ondownloadfile = async ({ contents }) => {
    window.requests.push(`download ${contents.length}`);
    return {};
  };
  await bridge.connect(new PostMessageTransport(view, view));
  if (srcdoc === undefined) iframe.src = src as string;
  else iframe.srcdoc = srcdoc;

  await initialized;
  await bridge.sendToolInput({ arguments: {} });
  await bridge.sendToolResult(result);
};

window.setHostTheme = (theme) => bridge?.setHostContext(contextFor(theme));
