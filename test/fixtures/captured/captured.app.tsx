import { toMcpApp } from "../../../src/index.js";
import { Captured } from "./Captured.js";

export default toMcpApp(Captured, {
  name: "captured",
  description: "Show the user's orders.",
  props: (data: { heading: string }) => ({ heading: data.heading }),
  network: { routes: [{ route: "GET /api/orders", query: ["status"] }, { route: "GET /api/orders/:id" }] },
});
