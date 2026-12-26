# to-mcp-app: product requirements (v1)

to-mcp-app runs a team's existing React components as MCP Apps in Claude and ChatGPT, unchanged, with one config file and a build step.

## The v1 demo

v1 is done when this sentence is true and shown:

> A developer takes an unmodified component from a real React + shadcn app, including one that fetches its own data, adds one config file and a build step, and it runs as an MCP App in Claude (web, desktop and mobile) and ChatGPT with working actions.

Every slice names the part of this sentence it moves forward. Work that moves none of it waits until after v1.

## The Svelte demo

Svelte 5 is the second framework, added after v1 ([ADR 0017](adr/0017-svelte-5-through-a-framework-free-core.md), [epic #57](https://github.com/pairbuilt/to-mcp-app/issues/57)). It is done when this sentence is true and shown, and every React test still passes:

> A developer takes an unmodified component from a real SvelteKit + shadcn-svelte app, adds one config file and a build step, and it runs as an MCP App in Claude and ChatGPT with working actions and its own data fetching.

Its slices name the part of this sentence they move forward. Nothing for Svelte is released yet; the rest of this document describes v1.

## User

A team with an existing React app or design system that wants a few of its real components inside AI hosts, served by its own MCP server. Authors starting from scratch benefit too, but they are not who v1 optimises for.

## Problem

MCP Apps let a server show interactive UI in Claude, ChatGPT and other hosts. Existing components already render there; the glue around them is missing:

- Data arrives as tool results, not as props or fetch calls.
- Actions must go through the host as tool calls, and outside network access is blocked by default.
- There is no app shell: providers, router and theme are missing.
- Every app author re-implements the same official patterns by hand.

## v1 scope

| Capability | What it means |
|---|---|
| `toMcpApp()` mapping | Tool results become props; callback props become app-only tool calls, model context updates or chat messages |
| Network bridge | The component's own `fetch`/XHR calls reach allowlisted routes through the MCP server ([ADR 0006](adr/0006-network-bridge.md)) |
| App shell | One `wrapper` declares the providers every exposed component needs |
| Theme mapping | Host theme variables mapped onto shadcn and Tailwind variables |
| Text fallback | The open tool's `text`, which hosts without UI show instead and the model always reads |
| Build | A Vite plugin emits one HTML file per app and a `manifest.json` ([ADR 0004](adr/0004-config-compiles-to-html-and-manifest.md), [0005](adr/0005-vite-plugin-build.md)) |
| Server helper | `to-mcp-app/server` registers apps, action tools and the bridge tool from the manifest |
| Direct fetch | Opt-in escape hatch for public or large data ([ADR 0012](adr/0012-direct-fetch-escape-hatch.md)) |

## Non-goals

- Frameworks other than React and Svelte 5 ([ADR 0017](adr/0017-svelte-5-through-a-framework-free-core.md)).
- A pattern-hook toolkit or dev framework; Skybridge and the ext-apps SDK cover it.
- Model-side selection or composition of components.
- Transpiling or editing components.
- A dev host or emulator; docs point to the ext-apps basic host, MCP Inspector and MCPJam.
- A token store or OAuth client ([ADR 0007](adr/0007-no-token-passthrough.md)).
- Built-in rate limiting (a hook only).
- In v1, later if needed: a shared bundle across apps, a guideline lint, a Skybridge adapter, streaming, and file transfer through the bridge beyond its body caps (binary bodies within them are carried).

## What works

The component is bundled and runs as an ordinary React app in the View, so how complex it is does not matter; what it expects from its surroundings does.

| Component uses | In v1 |
|---|---|
| Nested components, custom hooks, context, reducers, refs, portals, Suspense, lazy children | Works unchanged |
| React Query, SWR, axios, tRPC queries (anything over `fetch` or XHR) | Works through the bridge |
| Tailwind, CSS modules, CSS-in-JS from the app's own pipeline | Works through the Vite build |
| Store, query client, i18n or theme providers from higher up the app | Declare them once in the wrapper |
| Router hooks (`useNavigate`, `useParams`) | Wrapper supplies a memory router; links stay inside the View |
| The app's auth context ("current user") | Wrapper fills it from a tool result or a bridged route |
| `import.meta.env` / `process.env` | Supplied at build time |
| Relative image and font URLs | Inlined by the build |
| GraphQL (`POST /graphql`) | Works through the bridge as an opt-in write route; the bridge does not parse operations |
| WebSockets, SSE, subscriptions | Direct fetch only |
| Next.js Server Components, server actions, `next/image`, `next/link` | Not supported; client components only |
| `localStorage`, popups, `window.open` | Limited by the host sandbox |

This table moves to the README at `0.1.0`.

## Security requirements

The server is the security boundary. Each of these is a test, not a guideline:

- Every bridged call is authorized on the server as if made by arbitrary code holding the user's token: app-only visibility is not access control ([ADR 0006](adr/0006-network-bridge.md)).
- Unknown routes are denied; write routes are opt-in per route.
- The incoming MCP token is never forwarded upstream ([ADR 0007](adr/0007-no-token-passthrough.md)).
- Paths are matched with the reject-first pipeline, and upstream URLs are built only through `upstream()` ([ADR 0009](adr/0009-reject-first-route-matching.md)).
- Request and response headers pass strict allowlists in both directions; `Set-Cookie`, `Authorization`, `X-Forwarded-*` and method-override headers never pass.
- Default caps: 1 MB request body, 96 KB response body, 20 s upstream timeout. Over a cap is an explicit error, never silent truncation.
- Logs carry route id, method, status, latency and a hashed user id only.

Sources, measurements and the full threat model: [docs/research/bridge-auth-security.md](research/bridge-auth-security.md).

## Support

| | Supported |
|---|---|
| Hosts at release | Claude (web, desktop, mobile), ChatGPT |
| React | 18.3+, 19 |
| Svelte | 5 (planned) |
| SvelteKit | 2 and 3 (planned) |
| Node | 22+ |
| Vite | 6+ |
| MCP server SDK | v2 only ([ADR 0011](adr/0011-mcp-sdk-v2-only.md)) |
| Module format | ESM only |
| License | MIT |

## Quality gate

- Every PR: typecheck, lint, unit tests (mapping, bridge, route matching) and an end-to-end test of the in-repo example in a fake host built on ext-apps' host bridge.
- Every release: a written checklist run in real Claude and ChatGPT, including one iOS (WebKit) run; the spike covered only Android Chromium engines.
- `0.1.0` ships when the demo passes in both hosts, using the in-repo shadcn example and one external real app. Until 1.0 the README says the API may change.

## Plan

1. **Spike** (throwaway; done 2026-12-12, see Spike outcome): the network bridge on real Claude and ChatGPT, with a deliberately complex component: nested children, a custom hook, a context provider, React Query fetching through the bridge, and router hooks. It answered the questions open at the time.
2. **README-first API**: write the README as if v1 shipped (`toMcpApp` config, server helper, Vite plugin, bridge routes) and review it as one PR before implementation.
3. **Epics**: [App #2](https://github.com/pairbuilt/to-mcp-app/issues/2), [Bridge #3](https://github.com/pairbuilt/to-mcp-app/issues/3) and [Release #4](https://github.com/pairbuilt/to-mcp-app/issues/4), each a checklist of vertical slices derived backwards from the demo sentence.
4. **Build** slice by slice through the quality gate.
5. **Outreach**: share the spike demo on Skybridge's Discord before the API freezes.

## Spike outcome

The spike (2026-12-12) ran an unmodified, deliberately complex component through the bridge in Claude (Android app, web) and ChatGPT. The answers and evidence are in the research file's [spike results](research/bridge-auth-security.md#spike-results-2026-12-12). What they change in v1:

- **Message actions carry context.** A message action sends `updateModelContext` with what the View shows before `sendMessage`; without it the model answers from the first tool result.
- **Direct fetch sets `ui.domain`.** Claude's sandbox origin otherwise changes per conversation, so exact-origin CORS cannot work ([ADR 0012](adr/0012-direct-fetch-escape-hatch.md)).
- **No result-size workaround needed.** View-initiated calls returned 1,000,000 characters on both hosts; the 96 KB response cap stays a safety default, not a host limit.
- **Tooling pins.** TypeScript 6.0.x (dependency-cruiser does not support 7.0), plus `packageManager` and `engines` in `package.json`.
