# Features on top, environment as the role suffix

`src/` is organised by feature (folder names come from `GLOSSARY.md`: `bridge/`, `actions/`, `manifest/`, `wrapper/`, `theme/`, `fallback/`), and each file's role suffix names where it runs: `.client.ts` (browser), `.server.ts` (Node), `.build.ts` (Vite) or `.contract.ts` (shared types and schemas, no runtime dependencies). Three thin entry files (`src/index.ts`, `src/server.ts`, `src/vite.ts`) re-export the matching suffix. Layers by environment would scatter the bridge, our whole security surface, across three folders with its contract in a fourth; feature folders keep it, and its contract, in one place.

## Consequences

- dependency-cruiser in CI enforces two rules, each with an instruction as its comment: a `.client`/`.server`/`.build` file imports only its own suffix and `.contract` files; and a feature imports another feature only through its suffix files, never its internal helpers.
- No per-feature `index.ts`: one index mixing environments could pull server code into the browser bundle.
- Only `bridge/` gets its own `AGENTS.md`, holding the security invariants.
- Code is duplicated until its third use before it moves to shared code, and shared code holds no business logic.
