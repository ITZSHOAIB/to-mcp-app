# Standalone package on the official ext-apps SDK

to-mcp-app is its own package, built directly on `@modelcontextprotocol/ext-apps`, not a Skybridge feature or fork. Skybridge (Alpic) is a full framework with hooks and a dev loop; nothing in it wraps an existing component by config, maps tool results to props, or proxies `fetch` to tools, so the gap is real and narrow. Skybridge support comes later as an optional adapter, and we pitch the idea to Skybridge after the spike demo rather than before building.

## Consequences

- Scope stays narrow: no pattern-hook toolkit (Skybridge and the SDK cover it) and no model-side selection of components.
