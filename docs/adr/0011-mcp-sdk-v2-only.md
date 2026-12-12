# MCP TypeScript SDK v2 only

The server entry point supports only the v2 server SDK, which ext-apps 2.x already depends on and where handlers read `ctx.http.authInfo`. Supporting v1 (`@modelcontextprotocol/sdk`) would double the server surface for a legacy path.
