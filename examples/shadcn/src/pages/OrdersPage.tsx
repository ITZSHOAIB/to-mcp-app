// An ordinary page of an ordinary app: it loads and changes data with fetch, uses the router and the
// app's context, and takes a callback prop. It knows nothing about MCP.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Route, Routes, useParams } from "react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useMoney } from "@/lib/currency";

type Order = { id: string; item: string; total: number; status: "paid" | "refunded" };
type Props = { title: string; onAsk: (orderId: string) => void };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  if (!response.ok) throw new Error(`${response.status} ${path}`);
  return response.json();
}

export function OrdersPage({ title, onAsk }: Props) {
  return (
    <Routes>
      <Route path="/" element={<OrderList title={title} />} />
      <Route path="/orders/:id" element={<OrderDetail onAsk={onAsk} />} />
    </Routes>
  );
}

const Status = ({ status }: Pick<Order, "status">) => (
  <Badge variant={status === "paid" ? "default" : "secondary"}>{status}</Badge>
);

function OrderList({ title }: { title: string }) {
  const money = useMoney();
  const orders = useQuery({ queryKey: ["orders"], queryFn: () => api<Order[]>("/api/orders") });

  return (
    <Card>
      <CardHeader>
        <h1 className="font-semibold">{title}</h1>
      </CardHeader>
      <CardContent>
        {orders.isError && <p role="alert">Could not load your orders.</p>}
        <ul className="divide-y">
          {orders.data?.map((order) => (
            <li key={order.id} className="flex items-center gap-3 py-2">
              <Button asChild variant="link" size="sm">
                <Link to={`/orders/${order.id}`}>{order.id}</Link>
              </Button>
              <span className="flex-1">{order.item}</span>
              <span className="text-muted-foreground">{money(order.total)}</span>
              <Status status={order.status} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function OrderDetail({ onAsk }: Pick<Props, "onAsk">) {
  const { id = "" } = useParams();
  const money = useMoney();
  const queries = useQueryClient();
  const order = useQuery({ queryKey: ["orders", id], queryFn: () => api<Order>(`/api/orders/${id}`) });
  const refund = useMutation({
    mutationFn: () => api<Order>(`/api/orders/${id}/refund`, { method: "POST" }),
    onSuccess: () => queries.invalidateQueries({ queryKey: ["orders"] }),
  });

  return (
    <Card>
      <CardHeader>
        <Button asChild variant="link" size="sm" className="px-0">
          <Link to="/">All orders</Link>
        </Button>
        <h1 className="font-semibold">Order {id}</h1>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-3">
        {order.isError && <p role="alert">Could not load this order.</p>}
        {refund.isError && <p role="alert">The refund failed.</p>}
        {order.data && (
          <>
            <p>
              {order.data.item}, {money(order.data.total)}
            </p>
            <Status status={order.data.status} />
            <div className="flex gap-2">
              <Button disabled={order.data.status !== "paid" || refund.isPending} onClick={() => refund.mutate()}>
                Refund
              </Button>
              <Button variant="outline" onClick={() => onAsk(id)}>
                Ask about this order
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
