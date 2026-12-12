# Bridge, auth and security research (Q15–Q18)

Researched 2026-12-12. Scope: the fetch/XHR → app-only tool bridge for `to-mcp-app` (intercept in the View iframe → `App.callServerTool` → one `<app>__fetch` tool → server route allowlist → developer `forward(request, authInfo)`), plus the direct-fetch escape hatch via `_meta.ui.csp.connectDomains`.

## Sources (pinned)

| Key | Source | Version / commit |
|---|---|---|
| APPS | ext-apps spec SEP-1865, `specification/draft/apps.mdx` | [ext-apps@ceb8dba](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/specification/draft/apps.mdx) (main, 2026-12-12; package.json 2.1.0) |
| APPS-STABLE | ext-apps spec `specification/2026-01-26/apps.mdx` | [same commit](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/specification/2026-01-26/apps.mdx) |
| APPS-AUTHZ / APPS-CSP / APPS-PATTERNS | ext-apps `docs/authorization.md`, `docs/csp-cors.md`, `docs/patterns.md` | [same commit](https://github.com/modelcontextprotocol/ext-apps/tree/ceb8dba531b4b381f9167b850ee30c221c806e8f/docs) |
| MCP-AUTH | MCP spec 2026-07-28 (marked "latest" in `docs/docs.json`) `basic/authorization/index.mdx` + `security-considerations.mdx` | [modelcontextprotocol@f440e1e](https://github.com/modelcontextprotocol/modelcontextprotocol/tree/f440e1ea5997b8d47a736435652f99ccb7b5eeed/docs/specification/2026-07-28/basic/authorization); rendered at https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization |
| MCP-SBP | MCP Security Best Practices 2026-07-28 | [same commit](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/f440e1ea5997b8d47a736435652f99ccb7b5eeed/docs/docs/2026-07-28/tutorials/security/security_best_practices.mdx) |
| TS-SDK | typescript-sdk v2.5.0 (2026-12-08) | [afbf9de](https://github.com/modelcontextprotocol/typescript-sdk/tree/afbf9de8303246c7af7a60fa5baa5c85fe6e20db) |
| CLAUDE | Claude connector docs (`/docs/connectors/building/**`), fetched 2026-12-12 | https://claude.com/docs/llms.txt |
| OAI | OpenAI "Plugins" (Apps SDK) docs, fetched 2026-12-12 | https://developers.openai.com/plugins/llms.txt |
| MSWI | `@mswjs/interceptors` 0.45.15 (2026-12-04), MIT | tag v0.45.15 = [648d0f1](https://github.com/mswjs/interceptors/tree/648d0f1535e7e4bc445448ce2a3cb81d5418c3a9); I read the published `lib/browser` output |

Measured locally (Node v24.20.0, esbuild 0.25.12): bundle size and the route-matching tests marked "measured" below.

---

## Q15 Auth

### Facts

**Per-user identity in MCP (spec 2026-07-28)**
- Authorization is OPTIONAL. HTTP transports SHOULD follow it. Built on OAuth 2.1 draft-13, RFC 6750, 8414, 7591, **8707 (resource indicators)**, **9728 (protected resource metadata)**, 9207 and CIMD. ([MCP-AUTH index.mdx §Standards Compliance](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/f440e1ea5997b8d47a736435652f99ccb7b5eeed/docs/specification/2026-07-28/basic/authorization/index.mdx))
- Clients MUST send the `resource` parameter set to the MCP server's canonical URI. The token travels as `Authorization: Bearer` "in every HTTP request", never in the query string. (same file, §Resource Parameter Implementation, §Token Requirements)
- "MCP servers **MUST** validate that access tokens were issued specifically for them as the intended audience" (RFC 8707 §2). Invalid or expired tokens get HTTP 401. "MCP servers **MUST NOT** accept or transit any other tokens." (same file, §Token Handling)
- 2026-07-28 removes protocol sessions and `Mcp-Session-Id`, and drops the `initialize` handshake: every request carries its protocol version and client capabilities in `_meta`. It also says "List endpoints (`tools/list`…) no longer vary per-connection" ([changelog.mdx L12–14](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/f440e1ea5997b8d47a736435652f99ccb7b5eeed/docs/specification/2026-07-28/changelog.mdx)). So identity is per request (the bearer token), not per session.

**How the TS SDK exposes it**
- **v2 (current; ext-apps 2.x peer-depends on `@modelcontextprotocol/server ^2.0.0`** per [ext-apps package.json](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/package.json)): handlers read **`ctx.http?.authInfo`**, not `extra.authInfo`. `requireBearerAuth({ verifier, expectedResource })` checks the token and checks audience through `AuthInfo.resource`. ([TS-SDK docs/serving/authorization.md L65, L87, L113](https://github.com/modelcontextprotocol/typescript-sdk/blob/afbf9de8303246c7af7a60fa5baa5c85fe6e20db/docs/serving/authorization.md); handler example in [authorization.examples.ts L74–77](https://github.com/modelcontextprotocol/typescript-sdk/blob/afbf9de8303246c7af7a60fa5baa5c85fe6e20db/examples/guides/serving/authorization.examples.ts))
  - Caveat in the same doc (L89): `@modelcontextprotocol/express` 2.0.1 does not pass `expectedResource` through, so no audience check runs.
- `AuthInfo` shape ([core-internal/src/types/types.ts L727–771](https://github.com/modelcontextprotocol/typescript-sdk/blob/afbf9de8303246c7af7a60fa5baa5c85fe6e20db/packages/core-internal/src/types/types.ts)): `{ token: string; clientId: string; scopes: string[]; expiresAt?: number; resource?: URL; resourceMetadataUrl?: string; extra?: Record<string, unknown> }`. **It has no user/subject field.** The ext-apps doc's own example adds an ad-hoc `sub` ([APPS-AUTHZ](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/docs/authorization.md)). The user id has to come from the verifier, for example in `extra.sub`.
- v1 (`@modelcontextprotocol/sdk` 1.x): `RequestHandlerExtra.authInfo` ([v1.x src/shared/protocol.ts L246](https://github.com/modelcontextprotocol/typescript-sdk/blob/3b73021a0a2272c0c04c3917bcdb03398b3ec63f/src/shared/protocol.ts)). `AuthInfo` has the same shape minus `resourceMetadataUrl` ([v1.x src/server/auth/types.ts](https://github.com/modelcontextprotocol/typescript-sdk/blob/3b73021a0a2272c0c04c3917bcdb03398b3ec63f/src/server/auth/types.ts)).

**Token passthrough and confused deputy**
- Normative text: "If the MCP server makes requests to upstream APIs, it may act as an OAuth client to them. The access token used at the upstream API is a separate token, issued by the upstream authorization server. The MCP server **MUST NOT** pass through the token it received from the MCP client." ([security-considerations.mdx §Access Token Privilege Restriction](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/f440e1ea5997b8d47a736435652f99ccb7b5eeed/docs/specification/2026-07-28/basic/authorization/security-considerations.mdx))
- Best practices define token passthrough as an anti-pattern: "accepts tokens from an MCP client without validating that the tokens were properly issued _to the MCP server_ and passes them through to the downstream API". The listed risks are control circumvention, audit trail loss, trust-boundary breakage and multi-service compromise. The mitigation reads: "MCP servers **MUST NOT** accept any tokens that were not explicitly issued for the MCP server." ([MCP-SBP §Token Passthrough](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/f440e1ea5997b8d47a736435652f99ccb7b5eeed/docs/docs/2026-07-28/tutorials/security/security_best_practices.mdx))
- Confused deputy (same doc §Confused Deputy Problem; spec): "MCP proxy servers using static client IDs **MUST** obtain user consent for each dynamically registered client before forwarding to third-party authorization servers."
- RFC 8693 token exchange ([RFC 8693 §2.1](https://www.rfc-editor.org/rfc/rfc8693#section-2.1)): the server presents `subject_token` (the inbound MCP token) with `resource`/`audience` set to the upstream and gets back a new token scoped to the upstream. It needs an AS that supports it. The only RFC 8693 use in MCP's own extensions is client-side: Enterprise-Managed Authorization (ID-JAG) is how a *client* gets an MCP token ([ext-auth EMA 2026-07-28 L40–50](https://github.com/modelcontextprotocol/ext-auth/blob/7b5b697afaf985f029c25b70147c9689d75e0ab6/specification/stable/enterprise-managed-authorization/2026-07-28/enterprise-managed-authorization.mdx)). No MCP spec text addresses server→upstream exchange.

**Are app-initiated calls sent with the same auth as model calls?**
- Spec: App → Host → Server, "Call server tool via host proxy". "Hosts act as MCP servers (that can proxy the actual MCP server)". ([APPS L487, L560–572](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/specification/draft/apps.mdx)) The View never holds the MCP token.
- ext-apps auth doc: an app's `callServerTool` to a protected tool gets a 401, the host runs OAuth, then "retries the tool call with the acquired token" ([APPS-AUTHZ §UI-initiated auth escalation](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/docs/authorization.md)). The same host connection and credentials are used.
- The reference AppBridge forwards the View's `tools/call` on the host's single MCP `Client` ([app-bridge.ts L2016–2021](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/src/app-bridge.ts)). **It does not check visibility before forwarding.** That check is left to the host.
- **Claude:** "MCP tool calls are proxied through Claude's backend and egress from Anthropic's published IP ranges, not the user's device" ([CLAUDE mcp-apps/troubleshooting](https://claude.com/docs/connectors/building/mcp-apps/troubleshooting.md), §Assets or API requests fail only on iOS). "When your view calls your own server's tools with `app.callServerTool`, the user doesn't see the prompt" ([CLAUDE mcp-apps/app-tools §Approval](https://claude.com/docs/connectors/building/mcp-apps/app-tools.md)).
- **ChatGPT:** `window.openai.callTool` "Invoke another MCP tool from the widget (mirrors model-initiated calls)" ([OAI reference.md](https://developers.openai.com/plugins/reference.md)). ChatGPT connects to MCP servers with an OpenAI-managed mTLS client cert and from published egress IPs ([OAI llms-full](https://developers.openai.com/plugins/llms-full.txt), "how your MCP server can confirm that a request actually comes from ChatGPT"). On tool calls ChatGPT sends `_meta["openai/subject"]` ("Anonymized user id … for rate limiting and identification") and `openai/session` ([OAI reference.md §`_meta` fields the client provides](https://developers.openai.com/plugins/reference.md)).
  - **Unverified:** that widget-initiated calls go through the same server-side connection with the same OAuth token. I found no explicit sentence; "mirrors model-initiated calls" is the closest.

**Visibility semantics**
- `"app"`: "Tool is callable by the app from the same server connection only". Host MUST NOT list app-only tools to the model. "Host MUST reject `tools/call` requests from apps for tools that don't include `"app"`". "Cross-server tool calls are always blocked for app-only tools." Default is `["model","app"]`. ([APPS L414–421](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/specification/draft/apps.mdx); same text in [APPS-STABLE L395–402](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/specification/2026-01-26/apps.mdx))
- What the spec does **not** say:
  1. It does not require a host to reject a *model*-initiated call to an app-only tool. It only says the tool is left out of the model's list.
  2. It says nothing about server-side enforcement.
  3. It defines no marker that lets a server tell an app-originated call apart. `callServerTool` sends plain `tools/call` params ([app.ts L1567–1588](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/src/app.ts)), and any `_meta` in them comes from the View, so it can be forged.
- "If host does not support MCP Apps, tool behaves as standard tool" ([APPS §Behavior](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/specification/draft/apps.mdx)). A non-Apps client (CLI agent, inspector, any MCP client holding a token) sees and can call `product_card__fetch`, and so can its model.
- "Servers SHOULD check client capabilities before registering UI-enabled tools" ([APPS §Server Behavior](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/specification/draft/apps.mdx)). Capabilities are self-asserted, and on 2026-07-28 tool lists "no longer vary per-connection" (changelog above), so this is hygiene, not a control.
- **Spec threat model** ([APPS §Security Implications L2546–2708](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/specification/draft/apps.mdx)) names: malicious server HTML, sandbox escape, "View attempts unauthorized tool execution", exfiltration of host data, phishing. Every mitigation it lists belongs to the host: sandboxing, auditable JSON-RPC with logging of View-initiated calls, template review, CSP, and approval for app-*provided* tools. **It gives no server-side guidance for app → server calls.**

**What a compromised iframe (XSS or a malicious third-party script) can do**
These are all host-proxied with the user's credentials. In Claude, `callServerTool` runs without an approval prompt.
- Call every route on the allowlist with any method, path params, query and body the allowlist permits, as the user. That includes writes.
- Call **every server tool whose visibility includes `"app"`**. That is every tool left at the default `["model","app"]`, not just the bridge tool. It can also run `tools/list` and `resources/read` on the server ([APPS L560–590](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/specification/draft/apps.mdx)).
- Steer the model and the user with `ui/message`, `ui/update-model-context`, `ui/open-link` and `ui/download-file` (APPS L1085–1260), and with `sampling/createMessage` when the host offers it.
- Exfiltrate responses to any origin in `connectDomains` or `resourceDomains` (CSP limits it to those). With no CSP metadata, `connect-src 'none'` and `img-src 'self' data:` apply (APPS L283–297).
- It cannot read the MCP token or host cookies: the frame has a different origin and the host proxies the call (APPS L489–506).

### Risks
- The bridge tool is a **public authenticated API**, not a private channel. Any MCP client holding a valid token for the server can call it, and so can a model in a non-Apps host. Hiding it with `visibility` is UX, not access control.
- Any per-user secret or token reachable by `forward()` is reachable by any script running in the View.
- Using `authInfo.token` upstream breaks the MUST NOT.
- `AuthInfo` has no user id, so developers may key upstream tokens on `clientId`. That is the OAuth client (for example Claude), not the user, and would mix users.

### Recommended decision
- `forward(req, ctx)` receives `ctx = { authInfo: AuthInfo | undefined, route: { id, params }, signal, … }`. **The library never puts `authInfo.token` on the outbound request.** In dev mode it asserts this: it throws if the outbound `Authorization` equals `authInfo.token`.
- Docs recommend upstream credentials in this order:
  1. **Separate upstream OAuth**: the server is an OAuth client to the upstream and stores upstream tokens keyed by the verified user subject.
  2. **RFC 8693 token exchange** when the IdP supports it, which suits shared-IdP enterprise setups.
  3. **Service credential plus asserted user id**, only when the upstream is first-party and trusts the MCP server. Document that the server becomes the authorization point.
- Ship a `getUserId(authInfo)` hook (default: `authInfo.extra?.sub`, else throw). Warn against `clientId`.
- Docs state plainly: "app-only is not a security boundary". Authorize every bridged call on the server as if the caller were arbitrary code holding the user's token. Use the user's scopes, per-route scope requirements, and `readOnlyHint`/`destructiveHint` on the bridge tool.
- Default the *other* app tools the library registers to the narrowest visibility. Let developers mark which routes are writes, so the bridge can refuse writes unless enabled.

---

## Q16 Interception

### Facts: `@mswjs/interceptors` 0.45.15
- **No service worker.** The browser builds patch globals directly. `FetchInterceptor` (browser export `./fetch` → `lib/browser/interceptors/fetch/web.js`) replaces `globalThis.fetch` through `patchesRegistry.applyPatch(globalThis, "fetch", …)`, guarded by `hasConfigurableGlobal("fetch")`. If `fetch` is not configurable it is silently not applied. `XMLHttpRequestInterceptor` swaps `globalThis.XMLHttpRequest` for `new Proxy(XMLHttpRequest, { construct … })`. `BatchInterceptor` composes them. (MSWI `lib/browser/web-7HH6pKNx.js` ~L180–340 and `web-BrJZz9RS.js` ~L751–822 in the npm tarball; source `src/interceptors/fetch/web.ts`, `src/interceptors/XMLHttpRequest/` at [648d0f1](https://github.com/mswjs/interceptors/tree/648d0f1535e7e4bc445448ce2a3cb81d5418c3a9/src/interceptors))
  - MSW's *browser* `setupWorker` is what needs a service worker. Interceptors does not.
- **CSP compatibility (measured).** I bundled `BatchInterceptor + FetchInterceptor + XMLHttpRequestInterceptor` with esbuild (browser, minified) and grepped the output. There are no `eval(`, `new Function`, `new Worker`, `importScripts` or `createObjectURL` calls. The one `new Blob` builds an XHR `responseType="blob"` value in memory. `process.env` reads are guarded by `typeof process` (the `debug` dependency). The `debug` dependency touches `localStorage` inside try/catch. So it runs under the spec's default CSP: `script-src 'self' 'unsafe-inline'`, no `unsafe-eval` (APPS L283–297).
- **Size (measured):** 44,288 B minified, **14,381 B gzip**. The main parts are the XHR emulation (13.5 KB) and request-id/emitter code (9.4 KB). npm unpacked size is 1.86 MB, which includes the node builds.
- **License and maintenance:** MIT. 14 releases from 2026-09-25 to 2026-12-04 (`npm view @mswjs/interceptors time`), repo pushed 2026-12-07, 695 stars, 30 open issues ([GitHub](https://github.com/mswjs/interceptors)). Still 0.x, so semver allows breaking minors. Pin it.
- **Behaviour relevant to us (read in the 0.45.15 browser build):**
  - *Relative URLs*: string input that `URL.canParse` rejects is resolved as `new URL(input, location.href)`. XHR uses `toAbsoluteUrl()` → `new URL(url, location.href)`. **If the View document is `about:srcdoc`, `new URL("/api", "about:srcdoc")` throws.** Native fetch would have used the document base URL. The reference host writes the inner frame with `document.write`, and falls back to `srcdoc` ([basic-host/src/sandbox.ts L97–108](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/examples/basic-host/src/sandbox.ts)). **Unverified:** which of the two Claude and ChatGPT use.
  - *Redirects*: on a mocked 3xx with `redirect:"follow"` and a `Location`, the interceptor issues a new `fetch()` to the Location. It strips `authorization`/`cookie` cross-origin and caps at 20 hops (`followFetchRedirect`). That fetch goes through the patched global again.
  - *XHR*: `withCredentials` maps to `credentials: "include"`. `timeout` is emulated with `setTimeout`. Redirect Location is resolved against `location.href`.
  - *Abort*: open issues [#520](https://github.com/mswjs/interceptors/issues/520) (support aborting intercepted requests), [#693](https://github.com/mswjs/interceptors/issues/693) (fetch interceptor doesn't abort a long response; Node repro) and [#919](https://github.com/mswjs/interceptors/issues/919) (`requestAbortPromise` left pending). Our listener must wire `request.signal` into `callServerTool(…, { signal })` itself.
  - *Bodies*: the listener gets a real `Request`, so `await request.arrayBuffer()` works for `FormData`, `Blob`, `URLSearchParams` and streams. A streamed upload is buffered. Our `respondWith(new Response(bytes, init))` gives the component a real `Response` with `body`, `ok`, `status` and `statusText`. True streaming is not possible because the MCP tool result is one message.
  - *Scope*: only the iframe's own realm is patched. Workers, nested iframes and code that captured `fetch` before `apply()` bypass it.
- **axios 1.22.0 (2026-12-02):** `defaults.adapter = ['xhr', 'http', 'fetch']` ([lib/defaults/index.js L42 @ v1.22.0](https://github.com/axios/axios/blob/c3ce6ee3de8fe82bed2141f14846e2722021865a/lib/defaults/index.js)). **The browser default is XHR.** `new XMLHttpRequest()` runs per request ([lib/adapters/xhr.js L80](https://github.com/axios/axios/blob/c3ce6ee3de8fe82bed2141f14846e2722021865a/lib/adapters/xhr.js)), so the patched constructor is picked up. The fetch adapter resolves `fetch` per call (`let _fetch = envFetch || fetch`, [fetch.js L284](https://github.com/axios/axios/blob/c3ce6ee3de8fe82bed2141f14846e2722021865a/lib/adapters/fetch.js)) but captures `Request`/`Response` at module load. So XHR interception is mandatory, not optional.

### Facts: alternatives and prior art for the shim
- A hand-rolled `window.fetch` + `XMLHttpRequest.prototype.open/send` patch exists in [BuilderIO/agent-native `packages/core/src/mcp/embed-app.ts` L1086–1180 @ f198525](https://github.com/BuilderIO/agent-native/blob/f1985252f1719cebef9ea4c54ee049bbed7f4c16/packages/core/src/mcp/embed-app.ts). It rewrites same-origin and app-origin URLs to the app origin, attaches an embed token held in the iframe and sets `credentials:"omit"`. That is the opposite trust model: the token lives in the View.
- A fetch() → MCP tool bridge library: **Unverified / none found.** I ran GitHub code search for `callServerTool` + `XMLHttpRequest` (66 hits) and `callServerTool` + `globalThis.fetch` (51 hits), and a web search. I found no published library and no ext-apps example that proxies fetch to a tool. The ext-apps examples call named app-only tools directly ([APPS-PATTERNS](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/docs/patterns.md)).

### Edge cases
- **Relative URLs.** Match against a *virtual base* the library owns (for example `https://app.invalid/`), never against the sandbox origin. Normalise before interception: wrap `fetch`/`XHR.open` with a thin pre-resolver that uses `document.baseURI` and handles `about:srcdoc`, or pass the bridge base explicitly.
- **Absolute third-party URLs.** If they are not in the route table, pass them through (CSP then decides) or reject them. Make this a config option; the default is **reject with TypeError**, so data cannot leak silently to declared domains.
- **`<img>`, `<script>`, CSS `url()`, `<video>`.** These are not interceptable. Relative ones hit the sandbox origin and 404. The default `img-src 'self' data:` with no `blob:` means bridged images must become **`data:` URIs**, not `blob:` URLs, unless the host adds `blob:` (unverified for Claude and ChatGPT). Otherwise list a CDN in `resourceDomains`.

### Recommendation
Use `@mswjs/interceptors` (pinned `0.45.15`, `BatchInterceptor` with Fetch and XHR), applied **before any component module evaluates** (first script in the bundle). Add our own:
- a pre-resolver for relative URLs;
- `signal` wiring;
- redirect policy: the server follows allowlisted redirects, and the client sees `redirected=false` plus the final status;
- a passthrough or reject switch.

Re-evaluate a ~300-line hand-rolled shim only if the 14 KB gzip matters. XHR emulation (readyState, events, `responseType`) is the hard part, and that is what the library buys.

---

## Q17 Response scope

### Facts
- **Claude:** "Maximum tool result size ~150,000 characters" on claude.ai and Desktop. Claude Code: 25,000 tokens (`MAX_MCP_OUTPUT_TOKENS`). Timeout: 240 s per call ([CLAUDE index §Design within the size and timeout limits](https://claude.com/docs/connectors/building/index.md)). Above ~150k characters, with code execution active, Claude writes the result to the sandbox filesystem and "Your app receives a pointer… so it never hydrates". The docs advise app-initiated calls for on-demand data ([CLAUDE mcp-apps/troubleshooting](https://claude.com/docs/connectors/building/mcp-apps/troubleshooting.md)).
  - **Unverified:** whether the 150k threshold applies to app-initiated (`callServerTool`) results. The ext-apps chunking example uses 500 KB chunks (~683k base64 chars) ([APPS-PATTERNS §chunked](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/docs/patterns.md)), which suggests it may not.
- **ChatGPT:** no documented tool-result size limit (**Unverified**; I searched the OAI llms-full for size, limit, KB and tokens). `structuredContent` is "concise data… the model reads them verbatim" for model calls. `_meta` is "Delivered only to the component. Hidden from the model" ([OAI reference.md](https://developers.openai.com/plugins/reference.md)).
  - Cloudflare's server notes say ChatGPT hands a view's `tools/call` the `structuredContent`, not the text, and that Claude validates `structuredContent` against the listed `outputSchema` (`additionalProperties:false`) ([cloudflare/mcp AGENTS.md](https://github.com/cloudflare/mcp/blob/main/AGENTS.md)). That is a third party, not the host owner: **Unverified**.
- **ext-apps:** `structuredContent` is "optimized for UI rendering (not added to model context)" (APPS L1764). `content` stays mandatory ("Tools MUST return meaningful content array", APPS §Graceful Degradation). Binary goes as base64 in a tool result, chunked (APPS-PATTERNS, 500 KB/chunk example), or as a resource `blob` read through `app.readServerResource` (APPS-PATTERNS §binary blobs). Base64 costs 4/3: 150k chars ≈ 110 KB of binary.
- **The ext-apps resource-limit recommendations** (50 tools, 30 s, 10 MB) apply to *app-provided* tools, not server tools (APPS §5 Resource Limits).
- **Inbound size:** TS SDK v2 HTTP entry points reject bodies over **4 MiB** (default `DEFAULT_MAX_REQUEST_BODY_SIZE`) with 413, and batches over 100 messages ([requestBody.ts L1–5](https://github.com/modelcontextprotocol/typescript-sdk/blob/afbf9de8303246c7af7a60fa5baa5c85fe6e20db/packages/server/src/server/requestBody.ts), [streamableHttp.ts L165–169, L814–818](https://github.com/modelcontextprotocol/typescript-sdk/blob/afbf9de8303246c7af7a60fa5baa5c85fe6e20db/packages/server/src/server/streamableHttp.ts)).
- **Headers:**
  - RFC 9110 §7.6.1: intermediaries MUST remove `Connection` and every field it names, and SHOULD remove `Proxy-Connection`, `Keep-Alive`, `TE`, `Transfer-Encoding` and `Upgrade` ([RFC 9110 §7.6.1](https://www.rfc-editor.org/rfc/rfc9110#section-7.6.1)).
  - Fetch: forbidden request headers include `Cookie`, `Host`, `Origin`, `Referer`, `Connection`, `Content-Length`, `Proxy-*`, `Sec-*` and others. `X-HTTP-Method(-Override)` and `X-Method-Override` are forbidden only when the value names a forbidden method (CONNECT/TRACE/TRACK). `Set-Cookie`/`Set-Cookie2` are forbidden response headers ([Fetch Living Standard](https://fetch.spec.whatwg.org/#forbidden-request-header), fetched 2026-12-12).
  - So the browser strips `Cookie`/`Host` before our listener sees them. **But `Authorization`, `X-Forwarded-*` and `X-HTTP-Method-Override: DELETE` do arrive** and must be dropped on the server.
- **Errors:** MCP has two channels. Protocol errors are JSON-RPC errors (unknown tool, malformed request, server error). Tool execution errors are a result with `isError: true` (API failures, validation, business logic) ([MCP tools.mdx §Error Handling](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/f440e1ea5997b8d47a736435652f99ccb7b5eeed/docs/specification/2026-07-28/server/tools.mdx)). `callServerTool` rejects on a JSON-RPC error and resolves on any result (app.ts L1567–1588, `this.request`).

### Risks
- Forwarding `Set-Cookie` or upstream auth headers exposes upstream session material to the View, and so to any XSS.
- Reflecting `Server`, `X-Powered-By` and internal `Location` values leaks infrastructure.
- Mapping HTTP 4xx/5xx to `isError` makes the component see a network failure instead of a `Response` with `ok=false`. Some hosts may also surface `isError` text.
- Base64 bodies over ~100 KB may hit Claude's threshold, if it applies to app calls.

### Recommended decision
- **Result shape:**

  ```
  structuredContent: { status, statusText, headers: [[k,v]...], body: { encoding: "utf8"|"base64", data }, truncated?: false }
  ```

  Declare an exact `outputSchema`. `content: [{type:"text", text:"HTTP 200 GET /products/:id"}]` is a short summary with no body, so nothing leaks to the model and the "meaningful content" MUST is met.
- **Upstream HTTP errors are successful tool results:** `isError` absent, `status` preserved. The client builds `new Response(body, {status, statusText, headers})`, so `ok`, `status` and `statusText` are faithful.
- **`isError: true` only for bridge failures** (route denied, forward threw, timeout, too large) with `structuredContent.bridgeError = {code}`. The client maps these to `TypeError("Failed to fetch")`, the same way fetch reports network or CORS failures. Leave JSON-RPC errors to the SDK.
- **Request header allowlist (client → server)**, default `accept`, `accept-language`, `content-type`, `if-none-match`, `if-modified-since`, `if-match`, `range`, plus developer-declared `x-*` per route.
  - Always drop: `authorization`, `proxy-authorization`, `cookie`, `host`, `origin`, `referer`, `x-forwarded-*`, `forwarded`, `x-real-ip`, `x-http-method-override`, `x-http-method`, `x-method-override`, `connection` and everything it lists, `keep-alive`, `te`, `trailer`, `transfer-encoding`, `upgrade`, `content-length` (recomputed), `expect`.
- **Response header allowlist (upstream → View)**: `content-type`, `content-language`, `cache-control`, `etag`, `last-modified`, `content-disposition`, `retry-after`, plus `x-*` declared per route.
  - Always drop: `set-cookie`, `set-cookie2`, `www-authenticate` (map to 401 with no challenge), hop-by-hop headers, `content-encoding`/`content-length` (body is already decoded), `location` (the server follows allowlisted redirects), `strict-transport-security`, `alt-svc`, `server`, `x-powered-by`.
- **Size:** default max response body **96 KB pre-base64** (fits under 150k chars). Configurable. Over the cap → `bridgeError: "response_too_large"` (no silent truncation). Default max request body 1 MB. Document chunked/resource patterns for files.

---

## Q18 Tool design and route matching

### Facts
- No documented per-server tool-count limit for Claude or ChatGPT. **Unverified:** I searched CLAUDE `llms.txt` pages and OAI llms-full for tool counts. The spec's 50-tool figure applies to app-provided tools only.
- App-only tools never reach the model's list on compliant hosts (APPS L419). Other clients list them like any tool.
- On Claude, approval UI is per tool definition, and a change to name, title, description or input schema can trigger re-approval ([CLAUDE app-tools](https://claude.com/docs/connectors/building/mcp-apps/app-tools.md)). That page is about app-provided tools; `callServerTool` skips the prompt.
- Directory review requires `title` and `readOnlyHint`/`destructiveHint` on every tool ([CLAUDE review-criteria](https://claude.com/docs/connectors/building/review-criteria.md)).
- **path-to-regexp** advisories:
  - CVE-2024-45296 (backtracking; fixed 0.1.10/1.9.0/3.3.0/6.3.0/8.0.0)
  - CVE-2024-52798 (0.1.12)
  - **CVE-2026-4923** (multiple wildcards, fixed 8.4.0)
  - **CVE-2026-4926** (sequential optional groups, high, fixed 8.4.0)
  - CVE-2026-4867 (0.1.13)

  Source: GitHub Advisory DB ([GHSA-27v5-c462-wpq7](https://github.com/advisories/GHSA-27v5-c462-wpq7), [GHSA-j3q9-mxjg-w52f](https://github.com/advisories/GHSA-j3q9-mxjg-w52f), [GHSA-9wv6-86v2-598j](https://github.com/advisories/GHSA-9wv6-86v2-598j), [GHSA-rhx6-c78j-4q9w](https://github.com/advisories/GHSA-rhx6-c78j-4q9w), [GHSA-37ch-88jc-xwx2](https://github.com/advisories/GHSA-37ch-88jc-xwx2)). Latest is **9.0.1** (2026-12-04).
- **path-to-regexp defaults** ([Readme @ 9.0.1 fa86f57](https://github.com/pillarjs/path-to-regexp/blob/fa86f5718a587553ac87bf293ef553fc41b8c7c5/Readme.md)): `sensitive: false` (case-insensitive), `trailing: true`, `decode: decodeURIComponent`. "Can not handle arbitrarily ordered data (e.g. query strings…)".
- **URLPattern**: a Node global since v24.0.0, still **Stability 1 – Experimental** ([Node globals](https://nodejs.org/api/globals.html#class-urlpattern), [url](https://nodejs.org/api/url.html#class-urlpattern)). Not in Node 20 or 22.
- **Measured (Node 24.20.0, path-to-regexp 9.0.1):**

| Input to `match('/products/:id')` | Result |
|---|---|
| `/products/..%2Fadmin` | matches, `id = "../admin"` (decoded **after** matching) |
| `/products/%2e%2e` | matches, `id = ".."` |
| `/products/%252e%252e%252fadmin` | `id = "%2e%2e%2fadmin"` (a second decode downstream becomes traversal) |
| `/products/a%00b` | `id = "a\u0000b"` |
| `/PRODUCTS/1`, `/products/1/` | both match (default insensitive and trailing) |

  - `new URL("products/%2e%2e/admin", "https://u/api/")` → `/api/admin` (WHATWG treats `%2e` as a dot segment). String concat `'/api/products/' + '../admin'` → `/api/admin`. `compile('/products/:id')({id:'../admin'})` → `/products/..%2Fadmin` (safe).
  - URLPattern `{pathname:'/products/:id'}` returns the raw `..%2Fadmin` (no decode), is case-sensitive, and has no implicit trailing slash.
  - `URLSearchParams('a=1&a=2').getAll('a')` → both values: parameter pollution reaches `forward()` unless normalised.
- **OWASP and CWE:**
  - OWASP SSRF Prevention Cheat Sheet: prefer an allowlist, disable redirect following, and DNS pinning concerns ([L31–118 @ 0b9504f](https://github.com/OWASP/CheatSheetSeries/blob/0b9504fefdb5ab65a84943e88fb1436b5a534792/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.md)).
  - MCP-SBP §SSRF: block private ranges, validate redirect targets, use egress proxies, and "Avoid implementing IP validation manually".
  - OWASP REST Security: request size limit with 413, and 429 for rate limiting ([L72, L139](https://github.com/OWASP/CheatSheetSeries/blob/0b9504fefdb5ab65a84943e88fb1436b5a534792/cheatsheets/REST_Security_Cheat_Sheet.md)).
  - OWASP Logging "Data to exclude": access tokens, session ids, passwords, URL userinfo and sensitive query values ([L182–195](https://github.com/OWASP/CheatSheetSeries/blob/0b9504fefdb5ab65a84943e88fb1436b5a534792/cheatsheets/Logging_Cheat_Sheet.md)).
  - [OWASP WSTG HTTP Parameter Pollution](https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/07-Input_Validation_Testing/04-Testing_for_HTTP_Parameter_Pollution).
  - CWE: [22](https://cwe.mitre.org/data/definitions/22.html) path traversal, [41](https://cwe.mitre.org/data/definitions/41.html) path equivalence, [174](https://cwe.mitre.org/data/definitions/174.html) double decoding, [180](https://cwe.mitre.org/data/definitions/180.html) validate-before-canonicalize, [235](https://cwe.mitre.org/data/definitions/235.html) extra parameters, [918](https://cwe.mitre.org/data/definitions/918.html) SSRF, [441](https://cwe.mitre.org/data/definitions/441.html) confused deputy, [650](https://cwe.mitre.org/data/definitions/650.html) trusting method on server, [532](https://cwe.mitre.org/data/definitions/532.html) sensitive info in logs, [770](https://cwe.mitre.org/data/definitions/770.html) no limits.

### Risks
- **Matching:** a decoded param fed to string-built upstream URLs gives traversal or SSRF.
- **Normalisation mismatch:** the matcher and the upstream normalise differently (case, trailing slash, `;` matrix params, `//`). The allowlist then checks a different path from the one executed (CWE-180).
- **Query smuggling** into the upstream path: `?` or `#` inside a decoded param.
- **Host header or `X-Forwarded-Host`** flowing into absolute URL building.
- **Method override headers** honoured by the upstream framework: an allowlisted `POST` becomes `DELETE`.
- **ReDoS** with old path-to-regexp.
- **Unbounded calls** from a looping or compromised View.
- **Bodies or tokens in logs.**

### Recommended decision
- **One app-only tool per app**: `<app>__fetch`, with `title`, `annotations` (`readOnlyHint:false` if any write route exists, else `true`), a strict `inputSchema`, and an exact `outputSchema`. Per-route tools would multiply tools, approval surface and naming collisions for no security gain, because the allowlist does the authorization.
- **Input schema** (`additionalProperties:false`):
  - `method` is an enum of the methods used in the route table;
  - `path` is a string, `^/` and ≤ 2048 characters;
  - `query` is an array of `[k,v]` string pairs, ≤ 100;
  - `headers` is an object keyed only by allowlisted names;
  - `body` is `{encoding, data}` ≤ cap.
- **Matching pipeline on the server**, never in the View:
  1. Reject `path` containing `\`, NUL or control characters, `%2f`/`%5c` (any case), `%25`, `//`, `;`, or dot segments (literal or `%2e`). Reject `?` or `#` inside `path`.
  2. Canonicalise once: parse with `new URL(path, "https://bridge.invalid")`, require the pathname to equal the input, and lower-case nothing.
  3. Match with **path-to-regexp ≥ 9.0.1** (≥ 8.4.0 minimum), compiled once at startup with `{ sensitive: true, trailing: false }` and `decode` left default. Then validate each decoded param against a per-route schema (default `^[A-Za-z0-9._~-]{1,200}$`, and reject `.`/`..`).
  4. Look up the method from the tool argument only. Strip override headers.
  5. Query: allowlist keys per route (default: none). Treat duplicates as an error unless the route declares the key as an array.
- **Library helper for `forward()`:** `upstream(baseUrl, pattern, params, query)` builds with `compile()` (encodes `/` → `%2F`), then asserts `result.origin === base.origin` and `result.pathname.startsWith(base.pathname)`. Uses `redirect: "manual"`, and follows only redirects to the same allowlisted origin, at most 3. Never reads `Host`/`X-Forwarded-*` from input. Docs point to an egress proxy and RFC 9728-style private-IP blocking for any developer-supplied host.
- **URLPattern** stays an option for later, once it is non-experimental in Node LTS. It needs a pinned `urlpattern-polyfill` and its own dot-segment handling.
- **Limits** (defaults, overridable):
  - request body 1 MB;
  - response 96 KB;
  - upstream timeout 20 s, under Claude's 240 s;
  - per-user token-bucket rate limit, default 60/min, keyed by `getUserId(authInfo)` or `openai/subject` as a hint only;
  - concurrency 6 per user.
- **Logging:** route id, method, status, latency and user-id hash only. Never the body, query values, headers, `authInfo.token` or upstream tokens.

---

## Escape hatch: CSP `connectDomains` direct fetch

### Facts
- `connectDomains` maps to `connect-src`. Hosts "MUST NOT allow undeclared domains". Without metadata, `connect-src 'none'` applies (APPS L111–122, L283–297).
- The iframe MUST have `allow-scripts allow-same-origin` and a different origin from the host (APPS L493–495). Requests therefore carry a real `Origin` (not `null`), and the frame's cookies are third-party relative to the top-level site.
- **Claude origin:** `ui.domain` = first 32 hex characters of `sha256(serverUrl)` + `.claudemcpcontent.com`. Claude validates it and shows an error on mismatch. Local stdio servers can't use it ([CLAUDE mcp-apps/getting-started §Set ui.domain](https://claude.com/docs/connectors/building/mcp-apps/getting-started.md), [troubleshooting](https://claude.com/docs/connectors/building/mcp-apps/troubleshooting.md)). Without `ui.domain` the host "uses default sandbox origin (typically per-conversation)" (APPS `domain` doc).
- **Claude CORS guidance is inconsistent.**
  - The troubleshooting page says to allow `Origin` matching `*.claudemcpcontent.com` and return a matching `Access-Control-Allow-Origin`.
  - The embedded-sites page says a wildcard "lets other connectors' apps" frame the site and recommends the exact host ([CLAUDE embedded-sites](https://claude.com/docs/connectors/building/mcp-apps/embedded-sites.md)).
  - The wildcard lets **any connector's app** call your API from a browser.
- iOS WebKit omits `Referer` on cross-origin subresources, so allowlist on `Origin` (CLAUDE troubleshooting).
- **ChatGPT origin is changing.** The current origin is `<domain-derived>.web-sandbox.oaiusercontent.com`; the new one is **`https://mcp-endpoint-<sha256(serverUrl)[:32]>.web-sandbox.oaiusercontent.com`**. Update CORS and `frame-ancestors` "before **December 15**" (2026). Read the active value from `data-mcp-app-origin-generated`. Storage does not carry over. ([OAI widget-origin-migration](https://developers.openai.com/plugins/guides/widget-origin-migration.md), [OAI security-privacy §Network access](https://developers.openai.com/plugins/guides/security-privacy.md))
- **Cookies:** Chrome does not block third-party cookies by default. Firefox partitions them (Total Cookie Protection). Safari ITP blocks them, and Claude iOS is WKWebView. CHIPS `Partitioned` cookies are an option ([MDN Third-party cookies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies)). Both host origins change with the server URL, and ChatGPT's changes on migration, so cookie-session auth from the View is fragile.

### Risks
- The View must hold a credential: a token in JS or a third-party cookie. Any XSS can steal it, which the bridge never allows.
- CORS on a shared parent domain (`*.claudemcpcontent.com`, `*.oaiusercontent.com`) trusts every other app on it.
- `connectDomains` widens exfiltration targets for an XSS.
- The ChatGPT origin migration on 2026-12-15 breaks exact allowlists keyed to the old origin.

### Recommended decision
Keep it as an opt-in escape hatch for **public, credential-less endpoints, or streaming/large/binary data** the bridge can't carry. Docs require:
- exact-origin CORS for each host: the hash host per server URL, never a parent wildcard;
- `credentials: "omit"` by default;
- short-lived, narrowly scoped tokens minted through a bridge route if auth is unavoidable;
- no cookies.

The library computes both host origins from the server URL and prints them at startup.

---

## Prior art (brief)
- **ext-apps examples:** named app-only tools (polling, chunked reads, binary via resources). No fetch proxy. Threat model is host-side only. ([APPS-PATTERNS](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/docs/patterns.md))
- **BuilderIO agent-native `embed-app.ts`:** a hand-rolled fetch/XHR patch that redirects to the app origin with an iframe-held embed token. It shows the direct-fetch model's cost: the token sits in the View. (link above)
- **cloudflare/mcp:** server-side re-validation of every View-originated call ("whatever the view sends") for D1 Studio. Good precedent for treating app calls as untrusted ([AGENTS.md](https://github.com/cloudflare/mcp/blob/main/AGENTS.md); unpinned main).
- **OpenAI Apps SDK:** `openai/widgetAccessible` and `openai/visibility` are legacy equivalents of `_meta.ui.visibility` ([OAI reference.md](https://developers.openai.com/plugins/reference.md)). No fetch proxy is documented.
- **MCP-UI, Skybridge:** not reviewed. **Unverified** whether either offers a fetch-to-tool proxy.

---

## Consolidated threat model

| Threat | Vector | Mitigation | Owner |
|---|---|---|---|
| Bridge tool called outside the View | Non-Apps MCP client, or its model, sees `<app>__fetch` in `tools/list`; a token holder calls it directly | Treat the bridge as an authenticated public API: per-user authorization, route allowlist, write routes opt-in, per-route scopes | server developer (library provides hooks and defaults) |
| Prompt-injected model calls app-only tool | Model guesses the name; spec only hides it from the list | Same as above; host SHOULD reject (not mandated) | server developer / host |
| XSS or malicious 3rd-party script in View | Calls bridge and every `"app"`-visible tool as the user, with no approval prompt in Claude | Minimal visibility on all tools; reject unknown routes; write routes opt-in; strict CSP (no extra `resourceDomains`); dependency hygiene | library (defaults) / app developer / host (CSP) |
| Exfiltration from View | `connectDomains`/`resourceDomains`, `ui/message`, `ui/open-link` | Keep domains empty by default; warn when set; bridge returns only allowlisted headers | library / app developer / host |
| Token passthrough / confused deputy | `forward()` uses `authInfo.token` upstream | Library never forwards it; dev-mode assertion; docs: upstream OAuth or RFC 8693 | library + server developer |
| Cross-user mix-up | Upstream tokens keyed on `clientId` | `getUserId(authInfo)` hook; refuse when absent | library + server developer |
| Path traversal / encoded slash / double decode | `..%2F`, `%2e%2e`, `%252e` in `path` | Reject encoded `/`, `\`, `%25`, dot segments before matching; per-param regex; build with `compile()` | library |
| Case / trailing-slash mismatch | `/PRODUCTS/1/` matches but upstream routes differently | `sensitive:true, trailing:false`; canonical-form equality check | library |
| Query smuggling / parameter pollution | `?`/`#` in params, duplicate keys | Query keys allowlisted per route; duplicates rejected; params can't contain `?#/` | library |
| SSRF | `forward()` builds host or path from input; redirects | `upstream()` helper with origin and prefix assertion; `redirect:"manual"`; egress proxy; private-IP block | library (helper) + server developer |
| Header injection | `Host`, `X-Forwarded-*`, `Authorization`, `X-HTTP-Method-Override` from View | Request header allowlist; override headers dropped; method only from tool arg | library |
| Upstream secret leakage to View | `Set-Cookie`, `WWW-Authenticate`, `Location`, `Server` | Response header allowlist | library |
| ReDoS | Vulnerable path-to-regexp | ≥ 9.0.1 (≥ 8.4.0); patterns compiled at startup from dev config only | library |
| DoS / cost | Looping View, large bodies | Body caps, timeouts, per-user rate and concurrency limits, 413/429 mapped to `bridgeError` | library |
| Sensitive logging | Bodies, queries, tokens in logs | Log route id, status, latency, hashed user only | library |
| Large results lost | >~150k chars in Claude goes to a file pointer | 96 KB default cap; `response_too_large`; chunk or resource patterns | library |
| Direct-fetch CORS overreach | `*.claudemcpcontent.com` / `*.oaiusercontent.com` allowlist | Exact per-server origins; `credentials:"omit"`; no cookies | server developer (library computes origins) |
| Origin churn | ChatGPT migration 2026-12-15; origin tied to server URL | Compute origins from the exact URL; document migration | server developer |
| Interception bypass | `fetch` captured before patch; workers; `<img>`/`<script>` | Install interceptor first; data: URIs for bridged images; document limits | library |

## Decisions proposed
- **Q15:** `forward(req, { authInfo, userId, route, signal })`. The library never forwards `authInfo.token` and asserts this in dev. Docs recommend upstream OAuth keyed by user, then RFC 8693, then service credential plus asserted user. Docs state "app-only visibility is not access control".
- **Q16:** `@mswjs/interceptors@0.45.15` (pinned) with `BatchInterceptor(Fetch, XHR)` installed before component code. Our own relative-URL pre-resolver (handles `about:srcdoc`), signal wiring, server-side redirects, unknown absolute URLs rejected by default.
- **Q17:**
  - Faithful HTTP goes in `structuredContent` with an exact `outputSchema` and a text summary in `content`.
  - Upstream errors are normal results; only bridge failures set `isError`, and the client turns them into `TypeError`.
  - Strict header allowlists both ways; 96 KB response and 1 MB request caps by default.
- **Q18:**
  - One `<app>__fetch` tool with a strict schema and annotations.
  - Server-side matching: reject-then-canonicalise, then path-to-regexp ≥ 9.0.1 (`sensitive:true, trailing:false`), then per-param validation.
  - Query allowlist; `upstream()` builder using `compile()`; rate, size and time limits; redacted logs.
- **Escape hatch:** opt-in, for public or large/streaming data. Exact per-host origins (Claude hash host; ChatGPT `mcp-endpoint-<hash>` host after 2026-12-15), `credentials:"omit"`, no cookies, no long-lived tokens in the View.

## Open questions / unverified
1. Whether Claude and ChatGPT reject a **model-initiated** `tools/call` to an app-only tool. The spec only requires hiding it. Test on both hosts.
2. Whether ChatGPT widget-initiated calls use the same server-side connection and OAuth token as model calls. The docs say "mirrors model-initiated calls" and nothing more explicit.
3. Whether Claude's ~150k-character threshold applies to app-initiated `callServerTool` results. The ext-apps example's 500 KB chunks suggest not.
4. ChatGPT tool-result size limits: none documented.
5. Whether Claude and ChatGPT load the View via `document.write` (inherits a URL) or `srcdoc` (`about:srcdoc`). This decides relative-URL handling in interceptors. Test `location.href` and `document.baseURI` in both.
6. Whether either host adds `blob:` to `img-src`/`media-src`. Spec default is `data:` only.
7. Whether ChatGPT passes only `structuredContent` (not `content`) to the View for `tools/call`, and whether Claude enforces `outputSchema` with `additionalProperties:false`. Both claims come from cloudflare/mcp notes, not the hosts.
8. Host tool-count limits: none documented for Claude or ChatGPT.
9. How "Servers SHOULD check client capabilities before registering UI-enabled tools" (ext-apps) works under MCP 2026-07-28, where `tools/list` "no longer varies per-connection". Is per-request capability-gated listing allowed?
10. `@modelcontextprotocol/express` 2.0.1 drops `expectedResource`. Confirm the fixed version before recommending the Express adapter.
11. Prior art in MCP-UI and Skybridge: not reviewed.

---

## Spike results (2026-12-12)

Branch `spike/bridge` (throwaway). An unmodified orders app (axios over XHR, `fetch`, React Query, React Router, a context provider with a custom hook, nested components, a write mutation, a chat-message action) ran through the bridge on real hosts. In-View probes reported to the server; every claim below comes from the server's call log.

| Host | Client (`getHostVersion`) | Engine |
|---|---|---|
| Claude Android app | `ClaudeAndroid` 1.261209.19 | Android WebView (Chrome 158) |
| Claude web | `Claude` 1.0.0 | Chrome 158 on Android |
| ChatGPT Android app | `chatgpt` 0.0.1 | Android WebView (Chrome 158) |
| ext-apps basic host | `MCP Apps Host` 1.0.0 | Headless Chrome 159 (local) |

**Not covered:** desktop Chromium or Electron (same engine as the Android runs, so low risk), and iOS/Safari WebKit (different cookie and header behaviour). One iOS run goes on the release checklist.

### Open questions answered

| # | Question | Claude | ChatGPT |
|---|---|---|---|
| 1 | Can the model call an app-only tool? | **No.** The tool is absent from the model's tool list; asked to call `orders__fetch`, the model replied it has no such tool | **No.** The direct-call test was run and no model-initiated call reached the server |
| 2 | Real URL or `about:srcdoc`? | **Real URL**: `https://<hash>.claudemcpcontent.com/mcp_apps?stable-origin=true&…` | **Real URL**: `https://mcp-endpoint-<hash>.web-sandbox.oaiusercontent.com/?app=skybridge&…` (the post-migration origin is already live) |
| 3 | Size limit on View-initiated results | **None seen up to 1,000,000 characters** | **None seen up to 1,000,000 characters** |
| 4 | `blob:` images | **Load** (`data:` too); `localStorage` works | **Load** (`data:` too); `localStorage` works |
| 5 | View gets `structuredContent` from its own calls? | **Yes** | **Yes** |
| 6 | Same identity for model and View calls? | **Same path**: both via Anthropic's backend (`Claude-User`, 160.79.106.0/24). Model calls add `_meta["claudecode/toolUseId"]`; View calls do not. No login in the spike, so tokens were not compared | **Same path**: both via `openai-mcp/1.0.0`. Both carry `openai/subject` (anonymised user id) and `openai/session`; View calls add `openai/connector_id`, `openai/action_name`, `openai/link_id` |
| 7 | GraphQL | Not tested; still open | — |

### Bridge behaviour on real hosts (Claude and ChatGPT alike)

- Reads (axios/XHR with `?status=`, `fetch` by id), router navigation and context-based formatting all worked with the component unchanged.
- The write route (`POST /refund`) worked; React Query refreshed the view.
- Denied by the server (`route_denied`): a non-allowlisted route, `..%2F` traversal, an unknown query key, `DELETE` on a read-only route.
- Stopped in the View before any call: a third-party URL; the component's own `Authorization`, `X-Forwarded-For` and `X-HTTP-Method-Override` headers.
- Upstream `Set-Cookie` never reached the View.
- Upstream 404 reached the component as a `Response` with `status: 404` (ADR 0010 behaves as designed).

### New findings that change the design

1. **Claude's sandbox origin changes per conversation.** Two Claude Android runs against the same server URL got different `<hash>.claudemcpcontent.com` origins. Exact-origin CORS for direct fetch (ADR 0012) therefore needs `_meta.ui.domain` set; the library must set it when direct fetch is enabled. ChatGPT's origin was the same across runs.
2. **A message action needs model context.** "Ask Claude about this order" sent only the order id; the model answered from the stale first tool result and said it had no way to look further. Message actions should send `updateModelContext` with what the View shows before `sendMessage`.
3. **Hosts add identity hints to View calls.** ChatGPT sends `openai/subject` on both model and View calls. It may serve as a rate-limit key, but it is host-supplied metadata, not authentication; `getUserId` stays authInfo-based.
4. **Bundle size.** The View built to 623 KB (187 KB gzip) as one HTML file: React, router, React Query, axios, ext-apps with its MCP client, zod, interceptors. No host refused it; the size goes on the watch list, not the v1 scope.
5. **Tooling.** dependency-cruiser 18.9 does not support TypeScript 7.0 (pin TypeScript 6.0.x until 7.1). The first `pnpm` on this machine's PATH runs on its own Node 20 and skips rolldown's native binding; the repo needs `packageManager` and `engines` pinned.
6. **CORS on `/mcp` is only for browser-based dev hosts** (the ext-apps basic host calls the server from the page). Claude and ChatGPT call it server-side.
