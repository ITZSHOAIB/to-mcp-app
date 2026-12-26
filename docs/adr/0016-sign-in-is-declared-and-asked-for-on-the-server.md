# Sign-in is declared and asked for on the server

`securitySchemes` are set per tool in `registerApps` (the open tool, each action, the bridge tool), not in the app config: sign-in belongs to the server, and the manifest stays as it is. Server code asks for it by throwing `AuthRequired` from `open`, an action, `getUserId`, `allow` or `forward`. A thrown error works the same in all five, where a returned field could not: `forward` returns an HTTP `Response`. The library still keeps no tokens and checks none (ADR 0007).

## Consequences

- `securitySchemes` go in the tool's `_meta`, where OpenAI's SDK examples put them; the MCP SDK has no top-level field for them.
- The challenge reaches ChatGPT only. Claude starts sign-in from an HTTP 401 or 403 sent before the tool runs, which the developer's own server sends.
- On the bridge, the call fails with `auth_required`, so the component gets `TypeError: Failed to fetch`. It is the one bridge failure that carries the developer's own message.
