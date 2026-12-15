// The View side of the bridge (ADR 0006, 0008): the component's own same-origin fetch and XHR calls go to
// the app's bridge tool instead of the network. Other URLs are left alone, for the host's CSP to block.
import type { App } from "@modelcontextprotocol/ext-apps";
import { BatchInterceptor } from "@mswjs/interceptors";
import { FetchInterceptor } from "@mswjs/interceptors/fetch";
import { XMLHttpRequestInterceptor } from "@mswjs/interceptors/XMLHttpRequest";
import { type BridgeResponse, bridgeToolName, REQUEST_HEADERS } from "./bridge.contract.js";

export type Bridge = { connect(host: App): void };

/** Patches fetch and XMLHttpRequest; call it before the component renders. Requests wait for `connect`. */
export function installBridge(app: string): Bridge {
  let connect!: (host: App) => void;
  const connected = new Promise<App>((resolve) => {
    connect = resolve;
  });

  const interceptor = new BatchInterceptor({
    name: "to-mcp-app-bridge",
    interceptors: [new FetchInterceptor(), new XMLHttpRequestInterceptor()],
  });
  interceptor.on("request", async ({ request, controller }) => {
    const url = new URL(request.url);
    // location.origin is "null" in a sandboxed View; the URL still carries the real one.
    if (url.origin !== new URL(location.href).origin) return;

    const headers: Record<string, string> = {};
    request.headers.forEach((value, name) => {
      if (REQUEST_HEADERS.has(name)) headers[name] = value;
    });
    // Only write methods carry a body; a route that is not a write route refuses one.
    const body = request.method === "GET" || request.method === "HEAD" ? "" : await request.clone().text();
    const host = await connected;
    const result = await host
      .callServerTool({
        name: bridgeToolName(app),
        arguments: {
          method: request.method,
          path: url.pathname,
          query: [...url.searchParams],
          headers,
          ...(body ? { body } : {}),
        },
      })
      .catch(() => undefined);

    const response = result?.structuredContent as BridgeResponse | undefined;
    if (!result || result.isError || !response) {
      const why = result?.content?.[0]?.type === "text" ? result.content[0].text : "no answer from the host";
      console.warn(`to-mcp-app: ${request.method} ${url.pathname} failed: ${why}`);
      controller.errorWith(new TypeError("Failed to fetch"));
      return;
    }
    controller.respondWith(
      new Response(response.body.data, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      }),
    );
  });
  interceptor.apply();
  return { connect };
}
