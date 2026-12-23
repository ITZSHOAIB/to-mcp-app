---
"to-mcp-app": minor
---

First release. Run existing React components as MCP Apps in Claude and ChatGPT: `toMcpApp()` wraps a component, `registerApps()` serves it from your MCP server, `mcpApps()` builds it with Vite, and the bridge sends the component's own fetch and XHR calls through your server.
