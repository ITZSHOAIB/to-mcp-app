// The View side of the bridge (ADR 0006, 0008): the component's own same-origin fetch and XHR calls go to
// the app's bridge tool instead of the network. Its direct-fetch origins, data: and blob: are left alone;
// other http(s) URLs fail.
import type { App } from "@modelcontextprotocol/ext-apps";
import { BatchInterceptor } from "@mswjs/interceptors";
import { FetchInterceptor } from "@mswjs/interceptors/fetch";
import { XMLHttpRequestInterceptor } from "@mswjs/interceptors/XMLHttpRequest";
import {
  type BridgeResponse,
  bridgeToolName,
  encodeBody,
  fromBase64,
  NULL_BODY_STATUSES,
  REQUEST_HEADERS,
  VIRTUAL_BASE,
} from "./bridge.contract.js";

export type Bridge = { connect(host: App): void };

/**
 * Patches fetch and XMLHttpRequest; call it before any app module loads. Requests wait for `connect`. Requests to
 * a `direct` origin go to the network as they are, for the host's CSP to allow (ADR 0012).
 */
export function installBridge(app: string, direct: readonly string[] = []): Bridge {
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
    // data: and blob: URLs never reach a network.
    if ((url.protocol !== "http:" && url.protocol !== "https:") || direct.includes(url.origin)) return;
    const fail = (why: string) => {
      console.warn(`to-mcp-app: ${request.method} ${url.pathname} failed: ${why}`);
      controller.errorWith(new TypeError("Failed to fetch"));
    };
    if (!ownOrigin(url.origin)) return fail(`${url.origin} is not one the bridge carries`);
    // A throw from here would reach the component as a made-up 500 with the stack in it.
    try {
      const response = await carry(request, url);
      // An aborted request has been failed already; answering it again would throw.
      if (!request.signal.aborted) controller.respondWith(response);
    } catch (error) {
      if (!request.signal.aborted) fail((error as Error).message);
    }
  });

  /** The bridge tool's answer to a request, as a `Response`. Aborting the request cancels the call. */
  async function carry(request: Request, url: URL): Promise<Response> {
    const headers: Record<string, string> = {};
    request.headers.forEach((value, name) => {
      if (REQUEST_HEADERS.has(name)) headers[name] = value;
    });
    // Only write methods carry a body; a route that is not a write route refuses one.
    const bodiless = request.method === "GET" || request.method === "HEAD";
    const bytes = bodiless ? undefined : new Uint8Array(await request.clone().arrayBuffer());
    const body = bytes?.length ? encodeBody(bytes) : undefined;
    const host = await connected;
    request.signal.throwIfAborted();
    const result = await host.callServerTool(
      {
        name: bridgeToolName(app),
        arguments: {
          method: request.method,
          path: url.pathname,
          query: [...url.searchParams],
          headers,
          ...(body ? { body: body.data } : {}),
          ...(body?.encoding === "base64" ? { bodyEncoding: body.encoding } : {}),
        },
      },
      { signal: request.signal },
    );
    const answer = result.structuredContent as BridgeResponse | undefined;
    if (result.isError || !answer) {
      throw new Error(result.content?.[0]?.type === "text" ? result.content[0].text : "no answer from the host");
    }
    const empty = request.method === "HEAD" || NULL_BODY_STATUSES.has(answer.status);
    const data = answer.body.encoding === "base64" ? fromBase64(answer.body.data) : answer.body.data;
    if (data === undefined) throw new Error("the response body is not base64");
    return new Response(empty ? null : data, {
      status: answer.status,
      statusText: answer.statusText,
      headers: answer.headers,
    });
  }
  interceptor.apply();
  if (location.protocol === "about:") rebaseRequest();
  return { connect };
}

/** True for a URL of the View's own origin, which in an `about:srcdoc` View is the virtual one. */
function ownOrigin(origin: string): boolean {
  // location.origin is "null" in a sandboxed View; the URL still carries the real one.
  return origin === new URL(location.protocol === "about:" ? VIRTUAL_BASE : location.href).origin;
}

/**
 * Resolves a `new Request()` URL against the virtual base, as fetch and XHR do: an `about:srcdoc` document
 * would otherwise use its parent page's URL, path and all.
 */
function rebaseRequest() {
  globalThis.Request = new Proxy(globalThis.Request, {
    construct(target, [input, init], newTarget) {
      const url = typeof input === "string" ? new URL(input, VIRTUAL_BASE) : input;
      return Reflect.construct(target, [url, init], newTarget);
    },
  });
}
