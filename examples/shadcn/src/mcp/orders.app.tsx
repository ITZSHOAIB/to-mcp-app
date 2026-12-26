import { toMcpApp } from "to-mcp-app";
import { type Order, OrdersPage } from "@/pages/OrdersPage";
import { Providers } from "./providers";

export default toMcpApp(OrdersPage, {
  name: "orders",
  description: "Show the user's orders. They can open one, refund it and ask about it.",
  props: (data: { title: string }) => ({ title: data.title }),
  wrapper: Providers,
  displayModes: ["inline", "fullscreen"],
  // The page shows its own message when asking fails.
  actionErrors: false,
  actions: {
    // The context says what the View shows now: the model last heard from the open tool.
    onAsk: ({ id, item, total, status }: Order) => ({
      context: `The orders view shows order ${id}: ${item}, ${total} EUR, ${status}.`,
      message: `Tell me about order ${id}.`,
    }),
  },
  network: {
    routes: [
      { route: "GET /api/orders" },
      { route: "GET /api/orders/:id" },
      { route: "POST /api/orders/:id/refund", write: true },
    ],
  },
});
