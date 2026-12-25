---
"to-mcp-app": minor
---

Ask the host to sign the user in.

- `registerApps` takes `securitySchemes` per app, for the open tool, each action and the bridge tool.
- Throw `AuthRequired` (from `to-mcp-app/server`) in `open`, an action, `getUserId`, `allow` or `forward`, and the tool result carries the `mcp/www_authenticate` challenge ChatGPT reads. A bridged call fails with the new code `auth_required`.
- A View whose open tool answered with an error now shows its text, where it used to run `props` on the empty result.
