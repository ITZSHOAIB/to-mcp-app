import { toMcpApp } from "../../../src/index.js";
import { Orders } from "./Orders.js";

export default toMcpApp(Orders, {
  name: "orders",
  description: "Show the user's orders.",
  props: (data: { heading: string }) => ({ heading: data.heading }),
  network: {
    routes: [
      { route: "GET /api/orders", query: ["status"] },
      { route: "GET /api/orders/:id" },
      { route: "POST /api/orders/:id/refund", write: true },
    ],
  },
});
