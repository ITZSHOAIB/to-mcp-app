// The template's own Items route component, unchanged. The route module does not export it by name,
// so the app takes it from `Route.options.component`.
import { toMcpApp } from "to-mcp-app";
import { Route } from "@/routes/_layout/items";
import { Providers } from "./providers";

// biome-ignore lint/style/noNonNullAssertion: the route sets `component`.
export default toMcpApp(Route.options.component!, {
  name: "items",
  description: "Show the user's items. They can add, edit and delete them.",
  props: () => ({}),
  wrapper: Providers,
  network: {
    routes: [
      { route: "GET /api/v1/items/", query: ["skip", "limit"] },
      { route: "POST /api/v1/items/", write: true },
      { route: "PUT /api/v1/items/:id", write: true },
      { route: "DELETE /api/v1/items/:id", write: true },
    ],
  },
});
