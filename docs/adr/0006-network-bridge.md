# Network bridge through one app-only tool per app

A component's own `fetch`/XHR calls are intercepted inside the View and sent as calls to one app-only tool per app (`<app>__fetch`); the server checks each call against the app's route allowlist and calls the real API through the developer's `forward` hook. Hosts let a View fetch declared domains directly, but existing APIs then need CORS for sandbox origins and lose their cookies, so "unchanged components" needs the bridge.

## Consequences

- App-only visibility is not access control: hosts without MCP Apps support list the tool to their model, any client with a token can call it, and Claude runs View-initiated calls with no approval prompt. The server treats every bridged call as an authenticated public API call, denying by default.
- Routes are read-only (GET, HEAD) unless a route opts in with `write: true`; the tool's `readOnlyHint` follows from the route table.
- Size caps and an upstream timeout are built in; rate limiting is a hook with no default, since an in-memory limiter is wrong for multi-instance servers.
- One tool per app, not per route: the allowlist does the authorization, and per-route tools only multiply names and approval surface.

See `docs/research/bridge-auth-security.md` for sources and the threat model.
