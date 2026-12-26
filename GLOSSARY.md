# to-mcp-app

Runs existing React components as MCP Apps, unchanged.

## Language

**App**:
One existing component exposed to hosts, together with its config.
_Avoid_: widget, view (for the whole thing), atom

**App config**:
The single `*.app.tsx` file that defines an app: how tool results become props, what its actions do, its routes and its fallback.
_Avoid_: wrapper file, definition

**Manifest**:
The build output that tells the server everything about each app without importing it.
_Avoid_: schema, registry

**Host**:
The AI client that shows apps: Claude, ChatGPT and others.
_Avoid_: client (ambiguous with MCP client), platform

**View**:
The sandboxed iframe in which a host runs an app. Same meaning as in the MCP Apps spec.
_Avoid_: widget, frame

**Display mode**:
How the host shows a View: inline, fullscreen or picture-in-picture (`pip`). Same meaning as in the MCP Apps spec.
_Avoid_: layout, size

**Action**:
A callback prop of the component, mapped to an app-only tool call, a model context update or a chat message.
_Avoid_: handler, event

**Open tool**:
The model-visible tool that shows an app's View; it shares the app's name.
_Avoid_: show tool, launcher, main tool

**App-only tool**:
A server tool the View may call and the model is not shown.
_Avoid_: private tool, hidden tool

**Bridge**:
The path by which a component's own network calls reach its API through the server instead of directly.
_Avoid_: proxy (alone), network layer

**Bridge tool**:
The one app-only tool per app that carries bridged requests.
_Avoid_: fetch tool, proxy tool

**Route**:
An allowlisted method and path pattern the bridge will carry for an app.
_Avoid_: endpoint, rule

**Write route**:
A route allowed to change data; routes are read-only unless marked as one.

**Forward**:
The developer's server-side hook that turns an allowed bridged request into the real upstream request.
_Avoid_: handler, resolver

**Upstream**:
The real API a route reaches.
_Avoid_: backend (when it means the MCP server), origin

**Wrapper**:
The providers declared once and shared by every app.
_Avoid_: shell (in code), layout

**Fallback**:
The open tool's text result: what the model reads, and what a host without UI shows instead of the View.
_Avoid_: alt text, summary

**Direct fetch**:
The opt-in escape hatch in which the View calls an upstream itself, without the bridge.
_Avoid_: passthrough

**Sandbox origin**:
The origin a host gives a View. Claude and ChatGPT derive it from the server's exact URL, so an upstream reached by direct fetch can allow exactly that origin.
_Avoid_: widget origin, iframe origin, View domain

**Sign-in**:
The host getting the user's permission, with OAuth, to call the server's tools as them. The server runs it; the library stores nothing.
_Avoid_: login, account linking (except for ChatGPT's screen)
