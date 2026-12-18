# Interception with @mswjs/interceptors

The View intercepts `fetch` and `XMLHttpRequest` with `@mswjs/interceptors`, pinned to an exact version and installed before any component code runs. axios defaults to XHR in browsers, so XHR interception is required, and faithful XHR emulation is the hard part we would otherwise hand-write. It needs no service worker or eval (it works under the hosts' default CSP) and costs about 14 KB gzipped.

## Consequences

- We add our own relative-URL resolver against a virtual base, because the library throws on relative URLs when the View is an `about:srcdoc` document.
- Absolute URLs outside the route table are rejected by default; pass-through is opt-in.
- The pin is exact because the library is 0.x; upgrades are deliberate.
- "Rejected" means other-origin `http(s)` URLs: `data:` and `blob:` never reach a network, so they are left to the browser.
- The relative-URL resolver, and a fix for XHR `blob` responses that lose binary data, are source patches made while a View is built (`src/bridge/interceptors.build.ts`), so they hold only for the pinned version: a mismatch fails the View build.
