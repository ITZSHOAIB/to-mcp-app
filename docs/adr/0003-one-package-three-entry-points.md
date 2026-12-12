# One package with three entry points

to-mcp-app ships as a single ESM-only npm package with `to-mcp-app` (browser runtime), `to-mcp-app/server` (Node) and `to-mcp-app/vite` (build). The browser runtime and the server helper share a private protocol (action tool names, bridge payloads), so separate packages would let users upgrade one side and break silently. Subpath exports keep each bundle clean: React and Vite are optional peer dependencies needed only by the entry point that uses them.

## Considered options

- Separate packages (`@to-mcp-app/react`, `/server`, `/vite`): rejected; version drift between client and server is the failure we most want to make impossible.
