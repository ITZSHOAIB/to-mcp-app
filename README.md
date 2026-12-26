# to-mcp-app

Run your existing React components as [MCP Apps](https://github.com/modelcontextprotocol/ext-apps) in Claude and ChatGPT. You don't change the components: you add one config file per component and a build step.

```tsx
// src/mcp/orders.app.tsx
import { toMcpApp } from "to-mcp-app";
import { z } from "zod";
import { OrdersPage } from "../pages/OrdersPage"; // your component, unchanged
import { Providers } from "./providers";

export default toMcpApp(OrdersPage, {
  name: "orders",
  description: "Show the user's recent orders. They can open an order and refund it.",
  input: z.object({ status: z.enum(["open", "shipped"]).optional() }),
  props: (data: { heading: string }) => ({ heading: data.heading }),
  wrapper: Providers,
  network: {
    routes: [
      { route: "GET /api/orders", query: ["status"] },
      { route: "GET /api/orders/:id" },
      { route: "POST /api/orders/:id/refund", write: true },
    ],
  },
});
```

`OrdersPage` keeps calling `fetch("/api/orders/A-100")` or `axios.get("/api/orders")` the way it always did. In Claude and ChatGPT those calls reach your API through your MCP server, which checks each one against the routes above.

## Why

MCP Apps let an MCP server show interactive UI inside AI hosts. Your components already render there; what's missing is the glue:

- Data arrives as tool results, not as props or from your API.
- Actions must go through the host as tool calls. Outside network access is blocked.
- There is no app root: your providers, router and theme are missing.

to-mcp-app is that glue, built on the official [`@modelcontextprotocol/ext-apps`](https://www.npmjs.com/package/@modelcontextprotocol/ext-apps) SDK. For why this matters to an existing product, read [MCP Apps are the future of SaaS](https://sohab.dev/blog/mcp-apps-are-the-future-of-saas) by Sohab Sk. For how MCP Apps work, and where to-mcp-app fits, read [MCP Apps in a Nutshell](https://www.smithgajjar.dev/p/mcp-apps-in-a-nutshell) by Smith Gajjar.

## Install

```sh
npm install to-mcp-app @modelcontextprotocol/ext-apps @modelcontextprotocol/server zod
```

Requires Node 22+, React 18.3+ or 19, Vite 6+, and version 2 of the MCP server SDK. ESM only.

## Quick start

Three files: the app config (above), a build config and your server.

### 1. Build

```ts
// vite.mcp.config.ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { mcpApps } from "to-mcp-app/vite";

export default defineConfig({
  plugins: [react(), mcpApps({ apps: "src/mcp/*.app.tsx", outDir: "dist/mcp" })],
});
```

```sh
vite build --config vite.mcp.config.ts
```

Each app becomes one self-contained HTML file, plus a `manifest.json` that tells the server everything about every app. The build reuses your Tailwind, PostCSS and path aliases. It also works as a separate config in apps that don't use Vite, such as Next.js.

### 2. Serve

```ts
// server.ts
import { McpServer } from "@modelcontextprotocol/server";
import { registerApps } from "to-mcp-app/server";

export function createServer() {
  const server = new McpServer({ name: "shop", version: "1.0.0" });

  registerApps(server, {
    dir: "dist/mcp",
    getUserId: (authInfo) => authInfo?.extra?.sub as string | undefined,
    apps: {
      orders: {
        open: async ({ status }, ctx) => {
          const orders = await db.orders.list(ctx.userId, status);
          return {
            text: `${orders.length} orders: ${orders.map((o) => `${o.id} (${o.status})`).join(", ")}`,
            data: { heading: "Your orders" },
          };
        },
        forward: async (req, ctx) =>
          ctx.send("https://api.example.com", {
            headers: { authorization: `Bearer ${await apiTokens.get(ctx.userId)}` },
          }),
      },
    },
  });

  return server;
}
```

Connect `createServer()` to your HTTP transport as usual. The server never imports React or your components.

### 3. Try it

Add your server as a custom connector in Claude, or as a custom MCP server in ChatGPT, and ask for your orders.

## Example

[`examples/shadcn`](examples/shadcn) is a small shadcn app running as a View: an [ordinary page](examples/shadcn/src/pages/OrdersPage.tsx) with a router and context, its [app config](examples/shadcn/src/mcp/orders.app.tsx), its [build config](examples/shadcn/vite.mcp.config.ts) and its [server](examples/shadcn/server.ts) with a stand-in API. CI [runs it end to end](test/example.e2e.test.ts) in a test host. From a clone of this repo, with Node 22.22+:

```sh
corepack pnpm install
corepack pnpm build
corepack pnpm exec vite build --config examples/shadcn/vite.mcp.config.ts
node examples/shadcn/server.ts
```

The server listens on `http://127.0.0.1:3000/mcp` and has no sign-in. To reach it from Claude or ChatGPT, put a tunnel in front and name its host: `PUBLIC_HOST=your-tunnel.example.com node examples/shadcn/server.ts`. Anyone with that URL can then call it.

## How it fits together

| You write | Becomes |
|---|---|
| `toMcpApp(Component, config)` in `*.app.tsx` | One View (HTML) and its manifest entry |
| `input` and `description` | The **open tool** the model calls to show the View |
| `open` handler on the server | That tool's result: `text` for the model, `data` for the View |
| `props(data)` | Your component's props |
| `actions` | Callback props wired to app-only tools, chat messages or model context |
| `network.routes` and `forward` | The **bridge**: your component's own `fetch`/XHR calls reach your API |

## App config

`toMcpApp(Component, config)`:

| Field | Required | What it does |
|---|---|---|
| `name` | yes | App name, `snake_case`. Also the open tool's name |
| `description` | yes | Tells the model when to open this View |
| `input` | no | zod schema of the open tool's arguments. The server refuses wrong types, enum values, missing keys and broken lengths or patterns, and drops keys the schema does not list inside plain objects and arrays (keys inside unions, intersections, records and nullable objects pass through). Refinements and transforms are not run: check them in the handler, and never spread the arguments into another request. Types your `open` handler: `AppHandlers<OpenArgs<typeof app>>` |
| `props` | yes | Turns the open tool's `data` into the component's props |
| `wrapper` | no | Providers the component needs (store, query client, router, theme, i18n) |
| `actions` | no | Callback props, see [Actions](#actions) |
| `network` | no | Bridge `routes`, see [Network bridge](#network-bridge), and `direct` origins, see [Direct fetch](#direct-fetch) |
| `displayModes` | no | The modes the component works in, see [Display modes](#display-modes) |
| `actionErrors` | no | `false` to hide the View's message about a failed action, see [Failed actions](#failed-actions) |
| `theme` | no | `false` to skip mapping host theme variables to shadcn/Tailwind variables |

### Wrapper

Your component probably relies on providers set up at your app's root. Declare them once:

```tsx
// src/mcp/providers.tsx
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <CurrencyProvider code="EUR">{children}</CurrencyProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}
```

Use a memory router: links work inside the View, but can't navigate to other pages of your site.

### Theme

The View follows the host's light or dark theme and fonts. Host colors, borders and radius are mapped onto shadcn's variables (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring`, `--radius` and the rest), and the `dark` class is set on `<html>`, so shadcn and Tailwind components look native without changes. Variables the host doesn't send keep your own values. Set `theme: false` to keep your component's own styles.

## The host

A component can reach the host it runs in. `useHost()` returns the View's connected [ext-apps `App`](https://github.com/modelcontextprotocol/ext-apps), or `null` outside a View, so the component still works in your own app:

```tsx
import { useHost } from "to-mcp-app";

function Docs() {
  const host = useHost();
  if (!host) return <a href="https://example.com/docs">Docs</a>;
  return <button onClick={() => host.openLink({ url: "https://example.com/docs" })}>Docs</button>;
}
```

| Call | What it does |
|---|---|
| `host.getHostContext()` | Theme, locale, display mode, available display modes, size limits and safe areas |
| `host.addEventListener("hostcontextchanged", …)` | Tells you when any of those change |
| `host.requestDisplayMode({ mode })` | Asks for `inline`, `fullscreen` or `pip`, and answers with the mode now showing |
| `host.openLink({ url })` | Opens a link |
| `host.downloadFile({ contents })` | Saves a file |

A host may refuse or not support any of these. Listen with `addEventListener`: setting `ontoolresult` or another `on...` handler replaces the View's own, which stops your props updating.

### Display modes

List the modes your component works in, so the host can offer them:

```ts
displayModes: ["inline", "fullscreen"],
```

Without it, the View declares none. Ask for a mode with `host.requestDisplayMode`; the [example](examples/shadcn/src/mcp/providers.tsx) does it from its wrapper, leaving the page unchanged.

## Actions

An action maps a callback prop of your component to something the host does:

```tsx
actions: {
  onAddNote: {
    tool: { input: z.object({ orderId: z.string(), text: z.string() }) },
    args: (orderId: string, text: string) => ({ orderId, text }),
  },
  onAskAbout: (orderId: string) => ({
    context: `The user is looking at order ${orderId} in the orders view.`,
    message: `Tell me about order ${orderId}.`,
  }),
  onFilterChange: (status: string) => ({ context: `The orders view now shows ${status} orders.` }),
},
```

| Kind | Host does | Server side |
|---|---|---|
| `tool` | Calls an app-only tool named `<app>__<prop>`, for example `orders__onAddNote` | A handler under `actions` (below) |
| A function returning `message` | Posts a chat message as the user | Nothing |
| A function returning `context` | Updates what the model knows about the View. Each update replaces the last | Nothing |

When a function returns both, the context is sent first and the message waits for the host to take it, so the model knows what the View shows before it answers. If the host refuses the context, the message isn't sent.

A `tool` action's handler returns `data`; it is merged into the component's props, so the View updates. The server enforces `input` as it does for the open tool (same limits), and the handler runs on every call, from any client: authorize the user there, because the tool is only hidden from the model, not protected.

The action's props are left out of `props`: the View supplies them.

```ts
orders: {
  open: /* … */,
  actions: {
    onAddNote: async ({ orderId, text }, ctx) => {
      await db.notes.add(userOf(ctx.authInfo), orderId, text);
      return { data: { lastNote: text } };
    },
  },
},
```

Most components fetch their own data and don't need `tool` actions: give them [bridge routes](#network-bridge) instead.

### Failed actions

A callback resolves when its action worked. When it did not, it rejects with an `ActionError` (exported by `to-mcp-app`) whose `reason` is:

- `refused`: the host or your server answered with an error, which is the `message`.
- `failed`: no answer came back, or the call could not be made. It may have run.

Where React awaits the callback itself (`<form action={onAddNote}>`, or inside `startTransition`), catch the rejection yourself: React sends it to the nearest error boundary, and without one the View goes blank.

The View also shows the error above your component. A component that shows its own sets `actionErrors: false` in the app config:

```tsx
try {
  await onAddNote(orderId, text);
} catch (error) {
  setMessage(error instanceof Error ? error.message : "Could not add the note.");
}
```

## Network bridge

The bridge lets your component's own network calls work unchanged. It intercepts `fetch` and `XMLHttpRequest` (so axios, React Query, SWR and tRPC queries all work) and sends same-origin requests to an app-only tool, `<app>__fetch`. Your server checks each request against the app's routes and calls your `forward` hook, which makes the real API call. `data:` and `blob:` URLs are left to the browser, and any other origin fails. Aborting a request cancels its call. Binary bodies arrive byte for byte in both directions.

### Routes

```ts
network: {
  routes: [
    { route: "GET /api/orders", query: ["status"] },
    { route: "GET /api/orders/:id" },
    { route: "POST /api/orders/:id/refund", write: true },
  ],
},
```

- **Deny by default.** A request that matches no route fails, the way a network error does (`TypeError: Failed to fetch`).
- **Read-only by default.** A `GET` route also carries `HEAD`; declare no route for it. Any other method needs `write: true` on its route, and a `POST`, `PUT`, `PATCH` or `DELETE` route without it fails at startup. The bridge tool's `readOnlyHint` and `destructiveHint` follow from the route table: read-only without write routes, destructive with a `PUT`, `PATCH` or `DELETE`.
- **Query keys are allowlisted** per route. Unknown or repeated keys are refused.
- **Params are strict:** letters, digits and `._~-`, up to 200 characters. Encoded slashes, `..`, `%25` and similar are refused before matching.
- **Paths are case-sensitive** and have no implicit trailing slash.

### `forward`

```ts
forward: async (req, ctx) => {
  const token = await apiTokens.get(ctx.userId);
  return ctx.send("https://api.example.com", { headers: { authorization: `Bearer ${token}` } });
},
```

`req` is the request after checks: `method`, `route` (`id` and `params`), `query`, `headers` (allowlisted) and `body`, which is a string when it is UTF-8 text and a `Uint8Array` otherwise.

`ctx` gives you:

| Field | What it is |
|---|---|
| `ctx.send(base, init?)` | Sends the request to `base` plus the route's own path, with its params, query, method and body. `init` adds headers or overrides fields |
| `ctx.fetch(url, init?)` | `fetch` for anything else. `url` must come from `upstream()`. It follows no redirects and refuses to send the MCP access token (in the URL, a header or a body it can read) |
| `upstream(base, pattern, params, query?)` | Builds an upstream URL from a different path pattern. Params are encoded, so they can't change the path's shape. Import it from `to-mcp-app/server` |
| `ctx.userId` | From your `getUserId` hook |
| `ctx.authInfo` | The MCP request's auth info |
| `ctx.signal` | Aborts when the call runs out of time or the MCP request is cancelled, as when the component aborts. Whether a cancellation arrives depends on the host |

`forward` returns a `Response`. Its status reaches the component unchanged: a 404 from your API is a `Response` with `ok === false`, not a network error.

### Credentials

Your API's credentials stay on your server. to-mcp-app never forwards the MCP access token upstream (the MCP spec forbids it) and stores no tokens. Pick one:

1. **Upstream OAuth per user.** Your server is an OAuth client of your API and keeps tokens by user id. Best for third-party APIs.
2. **Token exchange (RFC 8693)**, when your identity provider supports it.
3. **A service credential plus the user id**, only for your own API, which then trusts your MCP server to say who the user is.

`getUserId` must return a real user id from your auth. The token's `clientId` names the AI host (for example Claude), not the user. With a `getUserId` hook, a call it names no user for is refused, in every handler. Without one, `ctx.userId` is `undefined`: set the hook on any server with per-user data.

The token guard on `ctx.send` and `ctx.fetch` looks for the token as it is sent (in the URL, a header value or a body it can read). It cannot see an encoded copy, such as base64, so never build credentials from `ctx.authInfo.token`.

### What the bridge won't do

- **Streaming, SSE, WebSockets.** Use [direct fetch](#direct-fetch).
- **Bodies over the [limits](#limits-and-hooks)** (default 1 MB request, 96 KB response). Raise them, or use direct fetch for files.
- **Third-party URLs.** Absolute URLs outside your routes fail unless `network.direct` allows their domain.
- **XHR `timeout` while a call is pending.** It starts counting only once the response arrives, so axios's `timeout` will not cut a slow call short. `limits.timeoutMs` still does.
- **Synchronous XHR.** It is not intercepted.
- **`<img>`, `<script>`, CSS `url()` and workers.** They load without the page's `fetch` or XHR, so the bridge never sees them, and the host's CSP blocks other origins. Let the build inline your images and fonts, or use `data:` URLs.

### GraphQL

The bridge knows nothing about GraphQL: declare `{ route: "POST /graphql", write: true }`. That carries mutations too, and marks the bridge tool as not read-only. To allow queries only, parse the operation in `allow` (or better, give `forward` a read-only credential):

```ts
import { Kind, parse } from "graphql";

allow: (req) => {
  if (req.route.id !== "POST /graphql") return true;
  // JSON only: an API that also reads form bodies could find another operation in the same text.
  if (!/^application\/json(\s*;\s*charset=utf-8)?$/i.test(req.headers.get("content-type") ?? "")) return false;
  const { query } = JSON.parse(String(req.body));
  return parse(query).definitions.every(
    (def) => def.kind !== Kind.OPERATION_DEFINITION || def.operation === "query",
  );
},
```

### Limits and hooks

```ts
registerApps(server, {
  // …
  limits: { requestBytes: 1_000_000, responseBytes: 96_000, timeoutMs: 20_000 },
  allow: async (req, ctx) => rateLimiter.take(ctx.userId ?? "anonymous"),
  onLog: (entry) => logger.info(entry),
  logSecret: process.env.LOG_SECRET,
});
```

- `allow` runs before `forward` on every bridged request (not before tool actions: authorize those in their handlers, where `ctx.userId` is available). Return `false` to refuse it: use it for rate limits and per-route scope checks. There is no built-in rate limiter, because an in-memory one is wrong on more than one server instance.
- `limits` apply to every app; each one left out keeps its default. A body over a cap fails, and is never cut short. The SDK's HTTP transport rejects requests over 4 MiB itself, so raising `requestBytes` near that has no effect.
- `timeoutMs` covers one whole bridged call: `getUserId`, `allow`, `forward` and reading the response. The call fails on time even if a hook ignores `ctx.signal`. **A write that timed out may still have reached your API**, so a retry can repeat it.

### Errors

An upstream 4xx or 5xx is an ordinary `Response`. When the bridge itself fails, the component gets `TypeError: Failed to fetch`, and the console and the tool result name one of these codes:

| Code | The bridge refused or gave up because |
|---|---|
| `route_denied` | No route matches the method, path and query, a read-only route got a body, a header value cannot be sent, or a binary body is not valid base64 |
| `not_allowed` | `allow` did not return `true`, or `getUserId` named no user |
| `auth_required` | `getUserId`, `allow` or `forward` threw `AuthRequired`, see [Sign-in](#sign-in) |
| `forward_failed` | `forward` threw or returned something other than a `Response` with an HTTP status, or the response body could not be read |
| `request_too_large` | The request body is over `limits.requestBytes` |
| `cancelled` | The MCP request was cancelled, as when the component aborted its request |
| `response_too_large` | The upstream body is over `limits.responseBytes` |
| `timeout` | The call took longer than `limits.timeoutMs` |

### Logging

`onLog` is called once for every bridged call, with these fields and no others:

| Field | What it holds |
|---|---|
| `routeId` | The route as declared, like `GET /api/orders/:id`. Missing when no route matched |
| `method` | The HTTP method. Missing when the View sent something else |
| `status` | The upstream status as a number, or one of the error codes above |
| `latencyMs` | How long the call took |
| `userHash` | HMAC-SHA256 of the user id. Missing without `getUserId`, or when the call failed before the user was looked up (`route_denied`, `request_too_large`) |

Paths, params, query values, headers, bodies and tokens are never logged. Set `logSecret` so one user hashes the same across restarts and server instances; without it each process uses its own random key. Whatever `onLog` throws is ignored, and the call does not wait for it. The open tool and actions are not logged.

## Sign-in

Your MCP server runs sign-in with your identity provider; to-mcp-app keeps no tokens and checks none. It helps the host learn when to start it.

Say how each tool may be called, per app:

```ts
orders: {
  open: /* … */,
  forward: /* … */,
  securitySchemes: {
    open: [{ type: "oauth2", scopes: ["orders:read"] }],
    actions: { onAddNote: [{ type: "oauth2", scopes: ["orders:write"] }] },
    bridge: [{ type: "oauth2", scopes: ["orders:read"] }],
  },
},
```

Declaring enforces nothing: check the token in your code. How you then ask for sign-in depends on the host.

**ChatGPT** reads a challenge from the tool result. Throw `AuthRequired` and the library puts it there. With a `getUserId` hook, throw it from the hook: it runs before every handler, and a call it names no user for is refused before `open` or an action could ask.

```ts
import { AuthRequired, registerApps } from "to-mcp-app/server";

registerApps(server, {
  dir: "dist/mcp",
  getUserId: (authInfo) => {
    const user = authInfo?.extra?.sub;
    if (typeof user === "string") return user;
    throw new AuthRequired({
      resourceMetadata: "https://shop.example.com/.well-known/oauth-protected-resource",
      description: "Sign in to see your orders.",
    });
  },
  apps: { /* … */ },
});
```

The hook covers every tool, so a server that has one offers no anonymous tools. To mix them, leave the hook out, list `{ type: "noauth" }` on the open ones, and check the user in each handler that needs one, throwing `AuthRequired` there (`open`, an action, `allow` or `forward`).

Pass `error: "insufficient_scope"` and `scope` when a signed-in user needs more. Serve the protected resource metadata at that URL: ChatGPT shows its sign-in only when the metadata, the tool's `securitySchemes` and the challenge are all there ([OpenAI's guide](https://developers.openai.com/apps-sdk/build/auth)). Whether it also does so for a call your View made (an action or a bridged request) has not been checked.

**Claude** ignores that challenge. It starts sign-in only from the HTTP response: `401` with `WWW-Authenticate: Bearer resource_metadata="…"`, or `403` with `error="insufficient_scope"` for more scopes ([Claude's guide](https://claude.com/docs/connectors/building/lazy-authentication)). Send it from your HTTP server, before the MCP SDK runs the tool. An app's tools are named `<app>`, `<app>__<prop>` for each action and `<app>__fetch` for the bridge.

## Direct fetch

For public, credential-free endpoints, or data the bridge can't carry (large files, streams), let the View call an upstream itself:

```ts
network: {
  routes: [/* … */], // optional: an app can use direct fetch alone
  direct: ["https://cdn.example.com"],
},
```

```ts
registerApps(server, {
  // …
  serverUrl: "https://shop.example.com/mcp",
});
```

- **Exact https origins only.** No path, trailing slash, wildcard or `http:`; anything else fails the build. Each origin goes into the View's Content Security Policy (`connectDomains`), and the bridge lets requests to it through unchanged. Any other origin still fails.
- **`serverUrl` is required** with direct fetch: give the URL exactly as hosts connect to it. Each host's sandbox origin is a hash of that exact string, so `https://shop.example.com/mcp/` (with a trailing slash) is another origin. A local stdio server has no URL, so it can't use direct fetch.
- **Allow the sandbox origin, exactly, in your upstream's CORS rules.** `registerApps` prints the Claude and ChatGPT origins once per process, to stderr. Never allow a parent domain such as `*.claudemcpcontent.com`: every other app on it could call you.
- **Send no credentials.** Don't allow credentials in CORS, and keep no secrets in the View: any script in it can read them. A component that asks for cookies gets a response the browser blocks.
- **Claude gets a stable origin.** Without one, Claude gives the View a new origin in every conversation, so the library sets `_meta.ui.domain` to Claude's value. ChatGPT derives its own origin from the server URL: it renders such a View and its direct fetch works, as the [release checklist](docs/release-checklist.md) shows. It also reads `ui.domain` as your app's domain for features such as "Open in app"; what it does with Claude's value there is unchecked.

## What works

Your component runs as an ordinary React app inside the host, so how complex it is doesn't matter. What it expects from its surroundings does.

| Your component uses | Status |
|---|---|
| Nested components, hooks, context, reducers, refs, portals, Suspense, lazy children | Works unchanged |
| React Query, SWR, axios, tRPC queries (anything over `fetch` or XHR) | Works through the bridge |
| Tailwind, CSS modules, CSS-in-JS from your build pipeline | Works through the Vite build |
| Store, query client, i18n or theme providers from your app's root | Declare them in the wrapper |
| Router hooks (`useNavigate`, `useParams`) | Works with a memory router in the wrapper; links stay inside the View |
| Your app's auth context ("current user") | Fill it in the wrapper from `data` or a bridged route |
| `import.meta.env` / `process.env` | Supplied at build time: `import.meta.env` from your `.env` files, `process.env.X` through your Vite `define` |
| Relative image and font URLs | Inlined by the build |
| GraphQL (`POST /graphql`) | Works through the bridge as a write route; see [GraphQL](#graphql) |
| WebSockets, SSE, subscriptions | Direct fetch only |
| Next.js Server Components, server actions, `next/image`, `next/link` | Not supported; client components only |
| `localStorage`, popups, `window.open` | Limited by the host's sandbox |

## Security

The MCP server is the security boundary. App-only tools are hidden from the model in Claude and ChatGPT, but any other MCP client with a valid token can call them, so every bridged request is checked as if it came from arbitrary code acting as the user:

- Routes deny by default, and writes are opt-in per route.
- Paths are rejected before matching if they could be read two ways.
- Request and response headers pass allowlists in both directions. `Authorization`, `Cookie`, `X-Forwarded-*`, method-override headers and `Set-Cookie` never pass.
- The MCP access token never goes upstream.
- Response bodies reach the View, never the model. The model sees only `HTTP 200 GET /api/orders/:id`.

The research behind these rules, with sources and a threat model, is in [docs/research/bridge-auth-security.md](docs/research/bridge-auth-security.md). The decisions are in [docs/adr](docs/adr).

## Hosts

Verified on Claude web, desktop, Android and iOS, and ChatGPT, with the [release checklist](docs/release-checklist.md): reads, writes, actions, forms, dialogs, clipboard, direct fetch and cancellation. Hosts that implement the MCP Apps standard (VS Code Copilot, Goose, Cursor and others) should work but are not part of the release checks.

To run the checks yourself, from a clone: `corepack pnpm host-check` starts a server with the example and the checks behind a tunnel, and prints the URL to add to each host.

## License

[MIT](LICENSE). Built by [Sohab Sk](https://sohab.dev) and [Smith Gajjar](https://www.smithgajjar.dev).
