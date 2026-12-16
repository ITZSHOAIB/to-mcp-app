# External real-app acceptance (#19)

The PRD's demo needs "an unmodified component from a real React + shadcn app, including one that fetches its own data". This file records which app proves that, why, and exactly what its component asks of the bridge. The run itself waits for the bridge slices it needs; its results will be added here.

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

A manual run, not CI: a pinned external repo would break our checks for reasons unrelated to us, and #18 is the CI showcase. It starts once #12 and #13 have merged.

1. Clone the app at the pinned commit outside this repo, and start its backend with `docker compose up -d db backend`.
2. Add `frontend/src/mcp/items.app.tsx` (the component, the wrapper above, and the four routes) and a `vite.mcp.config.ts` with `mcpApps()`. Install to-mcp-app from a local pack of this repo.
3. Build with `VITE_API_URL` unset, then serve the output with a `forward` hook that sends to `http://localhost:8000` with the superuser token.
4. Open it in the fake host: list, add, edit and delete an item. Then check it in Claude and ChatGPT as part of #20.
5. Record the results below, and file each finding as an issue or fix it.

## Results

Not run yet.
