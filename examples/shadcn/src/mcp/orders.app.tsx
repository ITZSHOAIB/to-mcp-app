import { toMcpApp } from "to-mcp-app";
import { OrdersPage } from "@/pages/OrdersPage";
import { Providers } from "./providers";

export default toMcpApp(OrdersPage, {
  name: "orders",
  description: "Show the user's orders. They can open one, refund it and ask about it.",
  props: (data: { title: string }) => ({ title: data.title }),
  wrapper: Providers,
  actions: {
    onAsk: (orderId: string) => ({
      context: `The user is looking at order ${orderId} in the orders view.`,
      message: `Tell me about order ${orderId}.`,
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
