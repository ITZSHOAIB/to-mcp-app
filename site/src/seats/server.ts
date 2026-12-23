import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/server";
import { registerApps } from "to-mcp-app/server";

export function createServer(api: string) {
  const server = new McpServer({ name: "harbour-hall", version: "1.0.0" });
  registerApps(server, {
    dir: join(import.meta.dirname, "dist/mcp"),
    apps: {
      seats: {
        open: () => ({
          text: "The seats for Friday are on screen.",
          data: { night: "fri" },
        }),
        forward: (_request, ctx) => ctx.send(api),
      },
    },
  });
  return server;
}
