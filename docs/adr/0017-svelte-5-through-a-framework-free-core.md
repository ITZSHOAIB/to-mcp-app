# Svelte 5 is the second framework, on a framework-free core

to-mcp-app supports Svelte 5 components, including those from a SvelteKit app, beside React. They are defined with `toMcpApp` from a new entry of this package, `to-mcp-app/svelte`, with the same config. The server, the manifest and the bridge stay the same. This supersedes [ADR 0002](0002-react-only.md).

ADR 0002 refused an abstraction with a single implementation. There are now two, so the View's logic (connecting, props, actions, errors, theme) moves into framework-free code, and each framework adds only a thin layer that renders it. A spike on 2026-12-23 showed the split is small: apart from types, only the View, `useHost()` and the theme hook are React code, and a Svelte View on the ext-apps core passed props, the wrapper, bridged requests, actions and the host theme.

## Considered options

- **A sibling package**, as ADR 0002 suggested: rejected. Both Views share the bridge and the private protocol with the server, so a second package could fall out of step with either. That is the failure [ADR 0003](0003-one-package-three-entry-points.md) exists to prevent.
- **A second View with its own copy of the logic:** rejected. Every fix to actions, errors or the theme would have to be made twice.
- **An adapter interface other frameworks can plug into:** rejected. Nobody has asked for a third framework, and the interface would become public surface.

## Consequences

- React and Svelte are both optional peer dependencies, and a user of one never needs the other, types included.
- A View feature ships for both frameworks, or its issue says why not.
- Svelte 4 is out: components that send events with `createEventDispatcher` have no callback props to map to actions.
- A View runs no SvelteKit routes, `load` functions or form actions. The open tool's data becomes the component's props, as it does for React.
