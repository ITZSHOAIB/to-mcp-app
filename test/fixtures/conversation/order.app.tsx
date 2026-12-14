import { toMcpApp } from "../../../src/index.js";
import { Order } from "./Order.js";

export default toMcpApp(Order, {
  name: "order",
  description: "Show one order.",
  props: (data: { id: string }) => ({ id: data.id }),
  actions: {
    onAsk: (id: string) => ({
      context: `The user is looking at order ${id}.`,
      message: `Tell me about order ${id}.`,
    }),
    onShow: (id: string) => ({ context: `The user is looking at order ${id}.` }),
    onSay: (id: string) => ({ message: `Order ${id} looks right.` }),
  },
});
