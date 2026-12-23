// A stand-in for your API, in memory. The same orders and answers as examples/shadcn/server.ts.
export type Order = { id: string; item: string; total: number; status: "paid" | "refunded" };

export function createOrdersApi(refunded?: string) {
  const orders: Order[] = [
    { id: "A-100", item: "Keyboard", total: 42, status: "paid" },
    { id: "B-200", item: "Monitor", total: 180, status: "paid" },
  ];
  for (const order of orders) if (order.id === refunded) order.status = "refunded";
  return (method: string, path: string): { status: number; body: unknown } => {
    const [, id, refund] = /^\/api\/orders(?:\/([\w-]+)(\/refund)?)?$/.exec(path) ?? [];
    if (method === "GET" && path === "/api/orders") return { status: 200, body: orders };
    const order = orders.find((candidate) => candidate.id === id);
    if (!order || method !== (refund ? "POST" : "GET")) return { status: 404, body: { error: "not found" } };
    if (refund) order.status = "refunded";
    return { status: 200, body: order };
  };
}
