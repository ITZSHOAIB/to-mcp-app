import { z } from "zod";
import { toMcpApp } from "../../../src/index.js";

function Orders({ status }: { status: string }) {
  return <p>{status}</p>;
}

export default toMcpApp(Orders, {
  name: "orders",
  description: "Show orders.",
  input: z.object({ status: z.enum(["open", "shipped"]) }),
  props: (data: { status: string }) => ({ status: data.status }),
});
