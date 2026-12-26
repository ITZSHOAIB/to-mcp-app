# Agent instructions

to-mcp-app runs existing React components as MCP Apps, unchanged. Use the words in `GLOSSARY.md` in code, docs and PR text.

## Before you change anything

- **Scope:** read `docs/prd.md`. A change must move one of its two demo sentences forward, v1's or Svelte's; say which part in the PR. Anything else waits. The landing page in `site/` is the one exception; it never ships in the package.
- **Decisions:** `docs/adr/` records what was decided and why. Follow them; to change one, propose a new ADR that supersedes it.
- **Bridge, auth or security work:** read `docs/research/bridge-auth-security.md` first. Its threat-model table lists the cases your tests must cover, and `test/threat-model.test.ts` maps each row to its tests.

## How to build

- Layout: features on top, environment as the file suffix (`.client`, `.server`, `.build`, `.contract`). See ADR 0013; dependency-cruiser enforces it.
- Lean code: add an option, export or adapter only when a real component in the example apps needs it. The smallest public surface wins.
- A View feature ships for React and Svelte 5, or its issue says why not (ADR 0017). Until the Svelte View exists, its issue names the Svelte slice that will add it.
- Tests first for logic (props mapping, bridge request and response handling, route matching), then the code.
- Reach for a maintained library before writing anything complex, and pin 0.x libraries exactly.
- Keep the three entry points apart: browser code never imports server or Vite code, and server code never imports React.

## Running checks

- Run pnpm through corepack (`corepack pnpm <script>`): it uses the version pinned in `package.json`, whatever `pnpm` is on the PATH.
- CI's `Checks / Required` job is the merge gate; the scripts in `package.json` are what it runs.
- Agents never merge, push to `main`, use an admin bypass, or change the ruleset: open a PR and stop. The human merges every PR.
- `/ship` slices are measured against these limits. Bridge code is security code by design, so `src/bridge/` is allowed even where its file names hit the gate's auth or secrets patterns; the review loop and the threat-model tests guard it instead.

```ship-limits
allow-paths: src/bridge/**
```

- `pnpm e2e` drives Playwright's Chromium. Where that browser can't be installed, set `E2E_BROWSER_CHANNEL` to an installed one (for example `msedge`).

## Security invariants

They live in `src/bridge/AGENTS.md`, next to the code they guard. Read it before any bridge, auth or security change.
