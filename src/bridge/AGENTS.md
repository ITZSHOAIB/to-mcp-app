# Bridge: security code

Any MCP client with a token can call `<app>__fetch`, so every call is untrusted input. Read `docs/research/bridge-auth-security.md` before changing anything here; its threat-model table lists the cases the tests must cover.

## Security invariants

A change that weakens one needs a superseding ADR first. Each gets a named test in the slice that builds it. `test/threat-model.test.ts` maps every row of the research's threat-model table to its tests, and to what lies outside the library and why; it fails when a row or a named test changes, so update it with them. A test run fails when any test ends skipped or todo (`test/no-skips.ts`), so a mapped test cannot be switched off unseen.

| Invariant | Tested in |
|---|---|
| The server authorizes every bridged call; app-only visibility is never relied on. | `bridge.server.test.ts` (denied calls never reach `forward`) |
| Unknown routes are denied; write routes are opt-in. | `routes.server.test.ts` (method rules, `write: true`), `bridge.server.test.ts` (write methods on non-write routes, `allow`, a missing user), `test/bridge.e2e.test.ts` |
| The incoming MCP token never goes upstream. | `bridge.server.test.ts` (`ctx.send` and `ctx.fetch` refuse it in a header, the URL or a body, binary included; no redirects) |
| Paths pass the reject-first pipeline; upstream URLs are built only by `ctx.send` or `upstream()`, which encode params and assert the base's origin and path prefix. `ctx.fetch` sends only to a URL `upstream()` made. | `routes.server.test.ts`, `upstream.server.test.ts`, `bridge.server.test.ts` |
| Headers pass the allowlists in both directions. | `bridge.server.test.ts`, `test/bridge.e2e.test.ts` |
| Logs hold route id, method, status, latency and a hashed user id, nothing more. | `bridge.server.test.ts` (`onLog`: exact fields, redaction, failed calls) |
| A body over a cap, or a call over its time, is an explicit error: nothing is cut short, and a hook that answers late never reaches `forward`. | `bridge.server.test.ts` (body caps in decoded bytes, timeout, a late hook) |

## How this folder works

- `bridge.contract.ts`: the wire format and both header allowlists, shared so the View and the server cannot drift.
- `routes.server.ts`: reject-first matching (ADR 0009). Matching happens only on the server, never in the View.
- `bridge.server.ts`: the tool, its hints, `getUserId`, `allow`, `forward` and `ctx.send`. `allow` runs on bridged calls only, and without a `getUserId` hook `ctx.userId` is `undefined` (both documented in the README). Upstream HTTP errors are results, bridge failures are errors (ADR 0010).
- An `AuthRequired` (ADR 0016) from `getUserId`, `allow` or `forward` fails the call with `auth_required` and the challenge. Its description reaches the model and the View, so it is the one hook message that does.
- `limits.server.ts`: the body caps and the time budget of one call. Both are checked on the server only.
- `log.server.ts`: the log entry, built field by field, and the user id hash.
- `upstream.server.ts`: `upstream()` and the guarded `ctx.fetch`. The token guard looks for the token as sent (URL, header values, readable bodies), not in an encoding of it such as base64.
- `bridge.client.ts`: the interceptor (ADR 0008). It lets the app's direct-fetch origins (ADR 0012) through untouched and fails every other origin. It is installed by the View's generated entry before the app's modules load, so a `fetch` they keep is the bridged one. Requests made then wait for the host, so a top-level `await` on one never finishes. It filters headers too, but only the server's filter counts. Its request listener must not throw: the interceptor turns a throw into a 500 whose body holds the stack.
- `interceptors.build.ts`: three source fixes to `@mswjs/interceptors` made while a View is built (relative URLs in `about:srcdoc`, lossy XHR blobs). Check them on every upgrade of the pin and drop what upstream fixed.
