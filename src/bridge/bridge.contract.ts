// The bridge's wire format, shared by the View and the server so the two sides cannot drift (ADR 0006, 0010).

/** A route the bridge carries, declared in the app config. */
export type BridgeRoute = {
  /** Method and path pattern, like `"GET /api/orders/:id"`. GET, or POST, PUT, PATCH or DELETE with `write: true`. */
  route: string;
  /** Lets the route change data. Required for every method but GET, and refused on GET. Routes are read-only otherwise. */
  write?: boolean;
  /** The query keys the route accepts. Any other key, or a repeated one, is denied. */
  query?: string[];
};

/** The methods that change data: a route with one needs `write: true`. */
export const WRITE_METHODS: ReadonlySet<string> = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** What relative URLs resolve against in an `about:srcdoc` View, which has no URL of its own (ADR 0008). */
export const VIRTUAL_BASE = "https://app.invalid/";

/** Statuses whose response has no body; a `Response` cannot be built with one. */
export const NULL_BODY_STATUSES: ReadonlySet<number> = new Set([204, 205, 304]);

/** The app-only tool that carries an app's requests. */
export const bridgeToolName = (app: string) => `${app}__fetch`;

/** What the View sends to the bridge tool. */
export type BridgeRequest = {
  method: string;
  path: string;
  query: [string, string][];
  headers: Record<string, string>;
  /** The request body; only write methods carry one. UTF-8 text, or base64 with `bodyEncoding`. */
  body?: string;
  /** Set when `body` is base64: the bytes are not UTF-8 text. */
  bodyEncoding?: "base64";
};

/** Body bytes as the wire carries them: UTF-8 text where they are that, base64 otherwise. */
export type WireBody = { encoding: "utf8" | "base64"; data: string };

/** An upstream response, status and all: a 404 is a result, not an error (ADR 0010). */
export type BridgeResponse = {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: WireBody;
};

/** Failures of the bridge itself. The View reports each as `TypeError("Failed to fetch")`. */
export type BridgeErrorCode =
  | "route_denied"
  | "not_allowed"
  | "auth_required"
  | "forward_failed"
  | "request_too_large"
  | "response_too_large"
  | "timeout"
  | "cancelled";

/** Request headers that may leave the View. Everything else is dropped, here and again on the server. */
export const REQUEST_HEADERS: ReadonlySet<string> = new Set([
  "accept",
  "accept-language",
  "content-type",
  "if-none-match",
  "if-modified-since",
  "if-match",
  "range",
]);

/** Upstream response headers the View may see. */
export const RESPONSE_HEADERS: ReadonlySet<string> = new Set([
  "content-type",
  "content-language",
  "cache-control",
  "etag",
  "last-modified",
  "content-disposition",
  "retry-after",
]);

/** The bytes as text, a byte order mark included, or `undefined` when they are not UTF-8. */
export function utf8Text(bytes: Uint8Array): string | undefined {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

export function encodeBody(bytes: Uint8Array): WireBody {
  const text = utf8Text(bytes);
  return text === undefined ? { encoding: "base64", data: toBase64(bytes) } : { encoding: "utf8", data: text };
}

/** The bytes of a base64 string, or `undefined` when it is not the one way to write them. */
export function fromBase64(data: string): Uint8Array<ArrayBuffer> | undefined {
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
  } catch {
    return undefined;
  }
  // atob skips white space and accepts missing padding; a value from the View gets no such latitude.
  return toBase64(bytes) === data ? bytes : undefined;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  // In chunks: spreading a large array into one call overflows the stack.
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
