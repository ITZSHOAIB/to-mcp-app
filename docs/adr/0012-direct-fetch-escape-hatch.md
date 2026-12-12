# Direct fetch is an opt-in escape hatch

A View may fetch a backend directly through CSP `connectDomains` only when the app opts in, and the docs limit it to public, credential-less endpoints or data the bridge cannot carry (large, binary, streaming). Credentials in a View are readable by any script in it, and CORS on a parent domain (`*.claudemcpcontent.com`, `*.oaiusercontent.com`) trusts every other app on it. The library computes each host's exact sandbox origin from the server URL and prints it, so CORS rules name one origin and send no cookies.

## Consequences

- When direct fetch is enabled, the library sets `_meta.ui.domain` on the View resource. The spike showed Claude otherwise gives the View a different `<hash>.claudemcpcontent.com` origin per conversation, which no exact CORS rule can name. ChatGPT's origin stayed the same across runs.
