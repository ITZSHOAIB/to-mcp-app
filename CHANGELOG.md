# to-mcp-app

## 0.3.0

### Minor Changes

- [#60](https://github.com/pairbuilt/to-mcp-app/pull/60) [`496e156`](https://github.com/pairbuilt/to-mcp-app/commit/496e156e54a34500ac5a85ededbeebe818a3d391) Thanks [@smithg09](https://github.com/smithg09)! - Ask the host to sign the user in.
  
  - `registerApps` takes `securitySchemes` per app, for the open tool, each action and the bridge tool.
  - Throw `AuthRequired` (from `to-mcp-app/server`) in `open`, an action, `getUserId`, `allow` or `forward`, and the tool result carries the `mcp/www_authenticate` challenge ChatGPT reads. A bridged call fails with the new code `auth_required`.
  - A View whose open tool answered with an error now shows its text, where it used to run `props` on the empty result.

## 0.2.0

### Minor Changes

- [#59](https://github.com/pairbuilt/to-mcp-app/pull/59) [`a92bf55`](https://github.com/pairbuilt/to-mcp-app/commit/a92bf551d0320c4a9daa39ab1443ab822f409e41) Thanks [@smithg09](https://github.com/smithg09)! - Components can use what the host offers.
  
  - `useHost()` gives a component the View's connected ext-apps `App` (host context, display modes, links, downloads), or `null` outside a View.
  - `displayModes` in an app config declares the modes the component works in.
  - An action's callback now rejects with an `ActionError` (`refused` or `failed`) when the action did not work, where it used to resolve. Catch it where React awaits the callback itself (`<form action={onSave}>`, `startTransition`), or the View can go blank. `actionErrors: false` hides the View's own message.

## 0.1.1

### Patch Changes

- [#55](https://github.com/pairbuilt/to-mcp-app/pull/55) [`8704842`](https://github.com/pairbuilt/to-mcp-app/commit/870484212554ecc6a97d2ab0acda9cf0a766de94) Thanks [@ITZSHOAIB](https://github.com/ITZSHOAIB)! - The repository moved to the `pairbuilt` organization: https://github.com/pairbuilt/to-mcp-app. Old links redirect.

## 0.1.0

### Minor Changes

- [#41](https://github.com/ITZSHOAIB/to-mcp-app/pull/41) [`823844e`](https://github.com/ITZSHOAIB/to-mcp-app/commit/823844e40ab737642450628c6c78180b65e8be2b) Thanks [@ITZSHOAIB](https://github.com/ITZSHOAIB)! - First release. Run existing React components as MCP Apps in Claude and ChatGPT: `toMcpApp()` wraps a component, `registerApps()` serves it from your MCP server, `mcpApps()` builds it with Vite, and the bridge sends the component's own fetch and XHR calls through your server.

### Patch Changes

- [#48](https://github.com/ITZSHOAIB/to-mcp-app/pull/48) [`11939f8`](https://github.com/ITZSHOAIB/to-mcp-app/commit/11939f8da4e599eee6e90c47359fc45e1fdaac09) Thanks [@smithg09](https://github.com/smithg09)! - Credit both authors, Sohab Sk and Smith Gajjar, in the license and package metadata.

- [#52](https://github.com/ITZSHOAIB/to-mcp-app/pull/52) [`2117628`](https://github.com/ITZSHOAIB/to-mcp-app/commit/21176286391eff53e892a1c109b3698f30607383) Thanks [@ITZSHOAIB](https://github.com/ITZSHOAIB)! - The README says what ships, and the release checklist (`docs/release-checklist.md`) passed in Claude web, desktop and Android, and ChatGPT.

## 0.1.0-beta.0

### Minor Changes

- [#41](https://github.com/ITZSHOAIB/to-mcp-app/pull/41) [`823844e`](https://github.com/ITZSHOAIB/to-mcp-app/commit/823844e40ab737642450628c6c78180b65e8be2b) Thanks [@ITZSHOAIB](https://github.com/ITZSHOAIB)! - First beta. Run existing React components as MCP Apps in Claude and ChatGPT: `toMcpApp()` wraps a component, `registerApps()` serves it from your MCP server, `mcpApps()` builds it with Vite, and the bridge sends the component's own fetch and XHR calls through your server.
