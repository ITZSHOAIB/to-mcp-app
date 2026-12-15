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

/** The app-only tool that carries an app's requests. */
export const bridgeToolName = (app: string) => `${app}__fetch`;

/** What the View sends to the bridge tool. */
export type BridgeRequest = {
  method: string;
  path: string;
  query: [string, string][];
  headers: Record<string, string>;
  /** The request body as UTF-8 text; only write methods carry one. */
  body?: string;
};

/** An upstream response, status and all: a 404 is a result, not an error (ADR 0010). */
export type BridgeResponse = {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: { encoding: "utf8"; data: string };
};

/** Failures of the bridge itself. The View reports each as `TypeError("Failed to fetch")`. */
export type BridgeErrorCode =
  "route_denied" | "not_allowed" | "forward_failed" | "request_too_large" | "response_too_large" | "timeout";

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
