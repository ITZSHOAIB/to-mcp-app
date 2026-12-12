# Upstream HTTP errors are tool results, not tool errors

An upstream 4xx or 5xx comes back as a normal tool result carrying the real status, so the component gets a `Response` with `ok === false`, exactly as with direct fetch. Only failures of the bridge itself (route denied, timeout, too large, `forward` threw) set `isError`, and the client turns those into `TypeError("Failed to fetch")`, which is how fetch reports network failures. The response travels in `structuredContent` with an exact output schema; `content` carries only a one-line summary, so the body never reaches the model.
