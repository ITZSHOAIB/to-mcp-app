# A failed action rejects its callback

An action's callback resolves when the action worked and rejects with an `ActionError` when it did not: `refused` when the host or the server answered with an error, `failed` when the call did not get through, so it may or may not have run. We chose rejecting over resolving with a result object because it is what a component's own callback does in its app, so existing `try`/`catch` code works unchanged.

The View still shows its own message by default, so a component that ignores the promise does not fail silently. `actionErrors: false` hides it for a component that shows its own.

## Consequences

- A component that ignores a rejected callback now logs an unhandled rejection to the View's console. Nothing else changes for it.
