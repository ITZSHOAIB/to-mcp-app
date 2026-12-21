// The example's MCP server, with a small in-memory API standing in for yours.
// Run it after `pnpm build` and the View's build: node examples/shadcn/server.ts
import { createServer as createHttpServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { hostHeaderValidation, originValidation, toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { registerApps } from "to-mcp-app/server";

type Order = { id: string; item: string; total: number; status: "paid" | "refunded" };

const listen = (server: Server, port: number) =>
  new Promise<string>((resolve) =>
    server.listen(port, "127.0.0.1", () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)),
  );

const SEED: Order[] = [
  { id: "A-100", item: "Keyboard", total: 42, status: "paid" },
  { id: "B-200", item: "Monitor", total: 180, status: "paid" },
];

export async function startApi(port = 0, seed = SEED) {
  const orders = seed.map((order) => ({ ...order }));
  const server = createHttpServer((req, res) => {
    const reply = (status: number, body: unknown) =>
      res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    const path = /^\/api\/orders(?:\/([\w-]+)(\/refund)?)?$/.exec(req.url ?? "");
    if (!path) return reply(404, { error: "no such path" });
    const [, id, refund] = path;
    if (!id) return reply(200, orders);
    const order = orders.find((candidate) => candidate.id === id);
    if (!order) return reply(404, { error: "no such order" });
    if (refund && req.method === "POST") order.status = "refunded";
    reply(200, order);
  });
  const url = await listen(server, port);
  const close = () => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  };
  return { url, close };
}

export function createServer(api: string) {
  const server = new McpServer({ name: "shadcn-orders", version: "1.0.0" });
  // This example has no sign-in. A server with per-user data sets `getUserId` and authorizes each call.
  registerApps(server, {
    dir: join(import.meta.dirname, "dist/mcp"),
    apps: {
      orders: {
        open: async () => {
          const orders: Order[] = await (await fetch(`${api}/api/orders`)).json();
          const list = orders.map((order) => `${order.id} (${order.status})`).join(", ");
          return { text: `${orders.length} orders: ${list}`, data: { title: "Your orders" } };
        },
        forward: (_req, ctx) => ctx.send(api),
      },
    },
  });
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const api = await startApi();
  const mcp = toNodeHandler(createMcpHandler(() => createServer(api.url)));
  // Local callers only, unless PUBLIC_HOST names the tunnel a host reaches this machine through.
  const allowed = ["localhost", "127.0.0.1", "[::1]", ...(process.env.PUBLIC_HOST ? [process.env.PUBLIC_HOST] : [])];
  const validHost = hostHeaderValidation(allowed);
  const validOrigin = originValidation(allowed);
  const server = createHttpServer((req, res) => {
    if (!validHost(req, res) || !validOrigin(req, res)) return;
    if (req.url !== "/mcp") return res.writeHead(404).end();
    void mcp(req, res);
  });
  console.log(`MCP server on ${await listen(server, Number(process.env.PORT ?? 3000))}/mcp`);
}
