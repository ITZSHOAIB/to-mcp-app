# Components get the ext-apps App itself

`useHost()` returns the View's connected ext-apps `App`, or `null` outside a View. We chose it over a narrower interface (host context, display modes, links, downloads): there is no wrapper to keep in step with the SDK, a component can use everything the host offers, and a library can type the host by the shape of the parts it uses.

## Consequences

- A component can break its own View: setting `ontoolresult` or another `on...` handler replaces the View's, which stops the props updating, and closing the app ends the bridge too. The documentation says to use `addEventListener`.
- A component can call any server tool the View may call. This adds no access: any script in the View could already post those messages to the host, and the server authorizes every call.
- The SDK's `App` is now part of our public surface, so a breaking change there is a breaking change here.
- One hook for the connection, none per host feature (ADR 0001).
