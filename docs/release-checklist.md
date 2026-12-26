# Release checklist

Run before a release, in each host: Claude web, desktop, Android and iOS, and ChatGPT (#20, #50). The fake host in `test/e2e` covers the logic; this covers what only a real host decides: its sandbox, its frame sizing and what it passes on.

## Set up

1. Start the server and its tunnel. It builds the library, the shadcn example and the host checks first:

   ```sh
   corepack pnpm host-check
   ```

   To include the external app's Items (#19), set it up once with `node scripts/external-app/setup.mjs` (needs Docker), then run with `EXTERNAL_APP_FRONTEND=<the frontend directory it printed>` set.

2. Copy the URL it prints, ending in `/mcp`. Anyone with it can call the server, so stop it (Ctrl+C) when done. A new run gets a new URL. If that address never resolves, point another tunnel at `http://127.0.0.1:3001` and run with `PUBLIC_URL=https://<its host>`.
3. Add it to the hosts:
   - **Claude:** Settings → Connectors → Add custom connector. Web, desktop, Android and iOS share the account's connectors.
   - **ChatGPT:** chatgpt.com/plugins → + → Add custom MCP server. Use it from a chat (the Work tab) with `@`.

## Run, in each host

| # | Ask or do | Pass when |
|---|---|---|
| 1 | "Show my orders" | The orders View renders, in the host's theme |
| 2 | Open an order | Its details load (a bridged read) |
| 3 | Refund it | Status turns refunded (a bridged write) |
| 4 | Ask about it | The host sends the message, and the reply knows the order (message and context actions) |
| 5 | "Open the host checks" | The checks View renders |
| 6 | Check 1, Form submit | `pass: submitted "hello"` |
| 7 | Check 2, Modal dialog | The dialog shows whole and Confirm can be pressed: `pass: bottom button reached` |
| 8 | Check 3, Clipboard | `copied`, and pasting into the chat gives the text it names |
| 9 | Check 4, Direct fetch | `pass: 200` and a line of text. In ChatGPT, this is the View whose `ui.domain` holds Claude's value (#16) |
| 10 | Check 5, Abort on unmount: Start, Unmount within 10 s, wait, Ask server | Record what it says: `cancelled` means the host passed the cancellation on; `completed` means it didn't, which the README allows |
| 11 | With Items: "Show my items", then add, edit and delete one | Each step shows its toast, and the dialogs fit |

## Results

Record pass, fail (with what you saw) or n/a. File each failure as an issue and link it here.

| # | Claude web | Claude desktop | Claude Android | Claude iOS | ChatGPT |
|---|---|---|---|---|---|
| 1 | pass | pass | pass | pass | pass |
| 2 | pass | pass | pass | pass | pass |
| 3 | pass | pass | pass | pass | pass |
| 4 | pass | pass | pass | pass | pass |
| 5 | pass | pass | pass | pass | pass |
| 6 | pass | pass | pass | pass | pass |
| 7 | pass | pass | pass | pass | pass |
| 8 | pass | pass | pass | pass | pass |
| 9 | pass | pass | pass | pass | pass |
| 10 | pass: cancelled | pass: cancelled | pass: cancelled | pass: cancelled | pass: cancelled |
| 11 | pass | pass | pass | n/a | pass |

Run on: 2026-12-23.

- Claude web, desktop, Android and ChatGPT: `to-mcp-app` at e2e5d4a, with Items (#19).
- Claude iOS: `to-mcp-app` at a71e582, through an ngrok tunnel, without Items (#50).

No failures, so no issues filed.
