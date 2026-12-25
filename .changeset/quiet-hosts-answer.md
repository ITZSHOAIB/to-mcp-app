---
"to-mcp-app": minor
---

Components can use what the host offers.

- `useHost()` gives a component the View's connected ext-apps `App` (host context, display modes, links, downloads), or `null` outside a View.
- `displayModes` in an app config declares the modes the component works in.
- An action's callback now rejects with an `ActionError` (`refused` or `failed`) when the action did not work, where it used to resolve. Catch it where React awaits the callback itself (`<form action={onSave}>`, `startTransition`), or the View can go blank. `actionErrors: false` hides the View's own message.
