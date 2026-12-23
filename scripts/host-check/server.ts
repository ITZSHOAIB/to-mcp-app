// The release checklist's server (#20, docs/release-checklist.md): the shadcn example's orders, the host checks
// and, when EXTERNAL_APP_FRONTEND is set, the external app's Items, behind one Cloudflare quick tunnel.
// Run it with `corepack pnpm host-check`, which builds everything first.
import { spawn } from "node:child_process";
import { createServer as createHttpServer } from "node:http";
import { join } from "node:path";
import { hostHeaderValidation, originValidation, toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler, type McpServer } from "@modelcontextprotocol/server";
import { registerApps } from "to-mcp-app/server";
import { createServer as createOrdersServer, startApi } from "../../examples/shadcn/server.ts";

const PORT = Number(process.env.PORT ?? 3001);
// Under the bridge's 20 s default timeout, so "cancelled" can only mean the host passed the cancellation on.
const SLOW_MS = 10_000;

let lastSlow = "none yet";

function slow(signal: AbortSignal): Promise<Response> {
  lastSlow = "running";
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      lastSlow = "completed: no cancellation arrived";
      resolve(Response.json({ done: true }));
    }, SLOW_MS);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        lastSlow = "cancelled";
        resolve(Response.json({ cancelled: true }));
      },
      { once: true },
    );
  });
}

/** The quick tunnel's URL, once cloudflared has one. Pinned: npx downloads and runs its binary. */
function tunnel(port: number): Promise<string> {
  const child = spawn("npx", ["-y", "cloudflared@0.9.0", "tunnel", "--url", `http://127.0.0.1:${port}`], {
    shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "pipe"],
  });
  process.on("exit", () => child.kill());
  return new Promise((resolve, reject) => {
    const scan = (chunk: Buffer) => {
      const found = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(String(chunk));
      if (found) resolve(found[0]);
    };
    child.stdout.on("data", scan);
    child.stderr.on("data", scan);
    child.on("exit", (code) => reject(new Error(`cloudflared exited with ${code} before it had a URL`)));
  });
}

/** The external app's Items (#19), signed in as its superuser; skipped unless EXTERNAL_APP_FRONTEND is set. */
async function itemsApp(): Promise<((server: McpServer) => void) | undefined> {
  const frontend = process.env.EXTERNAL_APP_FRONTEND;
  if (!frontend) return undefined;
  const api = process.env.EXTERNAL_APP_API ?? "http://localhost:8000";
  const login = await fetch(`${api}/api/v1/login/access-token`, {
    method: "POST",
    body: new URLSearchParams({
      username: process.env.EXTERNAL_APP_USER ?? "admin@example.com",
      password: process.env.EXTERNAL_APP_PASSWORD ?? "changethis",
    }),
  });
  if (!login.ok) throw new Error(`the external app's login answered ${login.status}: is its backend up?`);
  const { access_token: token } = (await login.json()) as { access_token: string };
  return (server) =>
    registerApps(server, {
      dir: join(frontend, "dist/mcp"),
      apps: {
        items: {
          open: () => ({ text: "Opened items.", data: {} }),
          forward: (_req, ctx) => ctx.send(api, { headers: { authorization: `Bearer ${token}` } }),
        },
      },
    });
}

const publicUrl = process.env.PUBLIC_URL ?? (await tunnel(PORT));
// Hosts hash this exact string for network.direct's sandbox origins, so it is what they must be given.
const serverUrl = `${publicUrl}/mcp`;
const orders = await startApi();
const items = await itemsApp();

const mcp = toNodeHandler(
  createMcpHandler(() => {
    const server = createOrdersServer(orders.url);
    registerApps(server, {
      dir: join(import.meta.dirname, "dist"),
      serverUrl,
      apps: {
        checks: {
          open: () => ({ text: "Opened the host checks.", data: {} }),
          forward: async (req, ctx) =>
            req.route.id === "GET /api/slow" ? slow(ctx.signal) : Response.json({ outcome: lastSlow }),
        },
      },
    });
    items?.(server);
    return server;
  }),
);

const allowed = ["localhost", "127.0.0.1", "[::1]", new URL(publicUrl).host];
const validHost = hostHeaderValidation(allowed);
const validOrigin = originValidation(allowed);
createHttpServer((req, res) => {
  if (!validHost(req, res) || !validOrigin(req, res)) return;
  if (req.url !== "/mcp") return res.writeHead(404).end();
  void mcp(req, res);
}).listen(PORT, "127.0.0.1", () => {
  console.log(`\nAdd this URL as a custom connector in Claude and a custom MCP server in ChatGPT:\n\n  ${serverUrl}\n`);
  console.log(`Apps: orders, checks${items ? ", items" : " (set EXTERNAL_APP_FRONTEND for items)"}. Ctrl+C stops.`);
});
