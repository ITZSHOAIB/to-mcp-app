# External real-app acceptance (#19)

The PRD's demo needs "an unmodified component from a real React + shadcn app, including one that fetches its own data". This file records which app proves that, why, and exactly what its component asks of the bridge. The run is recorded under Results.

## Criteria

1. React + shadcn/Tailwind, under an OSI license.
2. At least one client component that fetches its own data (`fetch`, axios, React Query or SWR) from its own same-origin API. Not React Server Components or server actions.
3. Runs locally without paid services.
4. Commits in the last 6 months.
5. A Vite SPA preferred over Next.js.

## Choice

**[fastapi/full-stack-fastapi-template](https://github.com/fastapi/full-stack-fastapi-template)**, pinned at `a79cf1cd4c4b3884b24a9361844726736ae423fb` (2026-12-05). MIT, about 46k stars. The frontend is React 19, Vite 8, TanStack Query and Router, shadcn components (Radix and Tailwind 4) and axios through a generated `@hey-api` client. The backend is FastAPI and Postgres in Docker Compose.

It meets all five criteria, none relaxed. Its API calls use relative paths (`/api/v1/...`) when `VITE_API_URL` is unset at build time (`baseURL: import.meta.env.VITE_API_URL ?? ""` in `main.tsx`), so the component's calls are same-origin with no code change.

The component is **`Items`** (`frontend/src/routes/_layout/items.tsx`): a table of the user's items, loaded with `useSuspenseQuery`, with add, edit and delete dialogs (react-hook-form + zod) and toasts. It is not exported by name, so the app config takes it as `Route.options.component`, which leaves the file unchanged.

## Other candidates

| App | Why not |
|---|---|
| [satnaing/shadcn-admin](https://github.com/satnaing/shadcn-admin) (MIT, 17k) | Its data comes from `@faker-js/faker` in memory (`src/features/*/data`); no component fetches anything (fails 2) |
| [BearStudio/start-ui-web](https://github.com/BearStudio/start-ui-web) (MIT, 1.8k) | TanStack Start, a full-stack framework, with oRPC; the calls are RPC over server routes rather than a component's own REST calls (fails 2 and 5) |
| [kriasoft/react-starter-kit](https://github.com/kriasoft/react-starter-kit) (MIT, 24k) | tRPC on Cloudflare Workers with Better Auth: a good second app later, heavier to run locally (weak on 3); not checked further |
| [supasheet/supasheet](https://github.com/supasheet/supasheet) (Apache-2.0) | Talks to a Supabase project by its own absolute URL, so the calls are cross-origin (fails 2) |

## What the component asks of the bridge

From the generated client (`frontend/src/client/sdk.gen.ts`) at the pinned commit. Every call goes through axios, which uses XHR in the browser.

| Action | Method and path | Query | Request body | Response | Needs |
|---|---|---|---|---|---|
| List | `GET /api/v1/items/` | `skip`, `limit` | none | JSON | #11 |
| Add | `POST /api/v1/items/` | none | JSON (`title`, `description`) | JSON | #12 (write route, request body) |
| Edit | `PUT /api/v1/items/{id}` | none | JSON | JSON | #12 |
| Delete | `DELETE /api/v1/items/{id}` | none | none | JSON (`message`) | #12 |

- **Routes to declare:** `GET /api/v1/items/` (the trailing slash is part of the path; the pattern matches exactly that), `POST /api/v1/items/`, `PUT /api/v1/items/:id`, `DELETE /api/v1/items/:id`. Item ids are UUIDs, which the default param rule accepts.
- **Request headers:** `Accept`, `Content-Type: application/json` on writes, and `Authorization: Bearer <token from localStorage>`. The bridge drops `Authorization`, as it should.
- **Credentials (#13):** the backend needs a JWT, so `forward` must bring its own. For the run: log in once with the template's `FIRST_SUPERUSER` from `.env` (`POST /api/v1/login/access-token`, form body) and send that token. This is the README's third credential pattern, a service credential plus the user.
- **Limits (#14):** the list asks for at most 100 items, well under the 96 KB response cap.
- **Edge cases (#15):** none of HEAD, 204, 304 or binary bodies. Whether React Query aborts a request that is still in flight when the component unmounts is to be seen in the run.

## Wrapper the app config needs

What `main.tsx` sets up around the app, which the component expects:

- a `QueryClient` and `QueryClientProvider`;
- sonner's `<Toaster>` (the dialogs report success and failure as toasts);
- `client.setConfig({ baseURL: "" })` from `@/client/client.gen`.

Left out on purpose: `main.tsx`'s 401/403 handler sends the window to `/login`, which makes no sense in a View. With it left out, a refused call shows an error toast instead. The dark-theme `ThemeProvider` is left out too, since to-mcp-app maps the host's theme onto the shadcn variables.

## To check in the run

- **Building:** the build imports the app config in Node, and with it the route module (`createFileRoute`) and the `@/` alias from the app's own Vite config.
- **Clipboard:** the table's copy-id button uses `navigator.clipboard`, which a host's sandbox may refuse.
- **Dialogs:** they are Radix portals, so they open inside the View's frame.
- **Bundle size:** with React Query, Router, Table, react-hook-form and zod.

## Run plan

A manual run, not CI: a pinned external repo would break our checks for reasons unrelated to us, and #18 is the CI showcase. Two commands (Docker, git, bun and corepack are needed; set `E2E_BROWSER_CHANNEL=msedge` where Playwright's Chromium is not installed):

```text
EXTERNAL_APP_DIR=<a directory outside this repo> node scripts/external-app/setup.mjs
EXTERNAL_APP_FRONTEND=<the frontend directory it prints> corepack pnpm external
```

1. `setup.mjs` clones the app at the pinned commit outside this repo, starts its backend (`docker compose up -d --build db backend`, then the template's own `scripts/prestart.sh` for the tables and the superuser), packs this repo, installs the pack, adds `scripts/external-app/files/` (`items.app.tsx`, `providers.tsx`, `vite.mcp.config.ts`) and builds with `VITE_API_URL` unset.
2. `pnpm external` (`scripts/external-app/items.run.ts`) logs in as the superuser, serves the View with a `forward` hook that sends to `http://localhost:8000` with that token, and in the fake host lists, adds, edits and deletes an item, checking the API itself after each step.
3. Check it in Claude and ChatGPT as part of #20.

The backend must be built before anything is added to the frontend: its image builds the template's own frontend from `frontend/package.json` and type-checks all of `frontend/src`, so our additions break that build. `setup.mjs` does it in that order.

## Results

**2026-12-21: passes**, on `a79cf1c`, three runs in a row. The Items component runs with no change to the template's source. The template's tracked files changed only in `frontend/package.json` and `bun.lock`, for the dependency on a local pack of this repo; everything else is the three added files.

| Step | Calls through the bridge | Result |
|---|---|---|
| Open | `GET /api/v1/items/?skip=0&limit=100` | The table and "Add Item" render inside the wrapper |
| Add | `POST /api/v1/items/`, JSON body, then a refetch | Toast "Item created successfully"; the API has the item |
| Edit | `PUT /api/v1/items/{uuid}`, JSON body | Toast "Item updated successfully"; the API has the new title |
| Delete | `DELETE /api/v1/items/{uuid}`, no body | Toast "The item was deleted successfully"; the API no longer has it |

The trailing-slash path, the UUID param, the `skip` and `limit` query keys, JSON request bodies and the server's own token (added in `forward`; the component sent none, its `localStorage` being empty) all went through as the research above predicted. The page logged no errors. The bridge needed no change.

**The "To check" list:**

- **Building:** the build imports the app config, and with it the route module and the `@/` alias, in Node without trouble. Two builds: the config's own (2 modules) and the View's (2774).
- **Bundle size:** `items.html` is 935 KB, one file.
- **Dialogs:** the Radix portals open inside the View's frame. They are `position: fixed` and centred, so they need a frame taller than themselves (see finding 2).
- **Clipboard:** not exercised. Left for #20.
- **Abort on unmount:** not exercised. Left for #20.

### Findings

1. **The fake host's sandbox was stricter than the reference host's. Fixed.** Every dialog in the template is a `<form onSubmit>`. The test host set `sandbox="allow-scripts allow-same-origin"`, so Save did nothing and the page logged `Blocked form submission ... 'allow-forms' permission is not set`. The reference host (`modelcontextprotocol/ext-apps`, `basic-host`) sets `allow-scripts allow-same-origin allow-forms`; the test host now does too (`test/e2e/host/host.ts`). **To check in #20:** that Claude and ChatGPT let a component's own form submit. A host that does not would make every `<form onSubmit>` component silently do nothing.
2. **The fake host never sizes the frame, so a dialog does not fit. Not a package bug; for #20.** The frame stays at the browser's default 300 by 150, and the 376 px dialog was centred at y = -105, with Save outside it. The run gives the frame 720 by 560, as a chat client would. **To check in #20:** that a modal dialog in a content-sized frame in Claude, ChatGPT and on mobile is reachable.
3. **Template quirks that `setup.mjs` handles, not findings against the package.** The backend image builds and type-checks the template's frontend (see the order above); the template has no compose service for its migrations and first superuser, so `scripts/prestart.sh` is run in the container; and the template's `bun` frontend is installed with `bun`.

Not found: any case where the bridge dropped, changed or refused a call the component made.

On Windows, `test/example.e2e.test.ts` fails before this change too: it spawns `node_modules/.bin/tsc` without `.cmd`. Linux CI is unaffected.
