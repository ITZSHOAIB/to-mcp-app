import { toMcpApp } from "to-mcp-app";
import { Checks } from "./Checks";

export default toMcpApp(Checks, {
  name: "checks",
  description: "Show the to-mcp-app host checks: form, dialog, clipboard, direct fetch and abort.",
  props: () => ({}),
  network: {
    routes: [{ route: "GET /api/slow" }, { route: "GET /api/slow/last" }],
    direct: ["https://api.github.com"],
  },
});
