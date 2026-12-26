// An ordinary page of an ordinary app: it loads and changes data with fetch, uses the router and the
// app's context, and takes a callback prop. It knows nothing about MCP.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Route, Routes, useLocation, useParams } from "react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useMoney } from "@/lib/currency";

export type Order = { id: string; item: string; total: number; status: "paid" | "refunded" };
type Props = { title: string; onAsk: (order: Order) => void | Promise<void> };

const focus = (element: HTMLElement | null) => element?.focus();

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  if (!response.ok) throw new Error(`${response.status} ${path}`);
  return response.json();
}

export function OrdersPage({ title, onAsk }: Props) {
  return (
    <div className="mx-auto w-full max-w-lg">
      <Routes>
        <Route path="/" element={<OrderList title={title} />} />
        <Route path="/orders/:id" element={<OrderDetail onAsk={onAsk} />} />
      </Routes>
    </div>
  );
}

const Status = ({ status }: Pick<Order, "status">) => (
  <Badge variant={status === "paid" ? "secondary" : "outline"}>{status === "paid" ? "Paid" : "Refunded"}</Badge>
);

function Loading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-3 py-2">
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
    </div>
  );
}

type LoadErrorProps = { message: string; onRetry: () => void; focusRetry?: boolean };

function LoadError({ message, onRetry, focusRetry }: LoadErrorProps) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 py-2">
      <p className="text-sm">{message}</p>
      <Button variant="outline" size="sm" ref={focusRetry ? focus : undefined} onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function OrderList({ title }: { title: string }) {
  const money = useMoney();
  const orders = useQuery({ queryKey: ["orders"], queryFn: () => api<Order[]>("/api/orders") });
  const count = orders.data?.length;
  const from: string | undefined = useLocation().state?.from;

  return (
    <Card className="gap-2 pb-2">
      <CardHeader className="flex items-baseline justify-between gap-2">
        <h1 className="font-semibold tracking-tight">{title}</h1>
        {!!count && (
          <p className="text-sm text-muted-foreground">
            {count} {count === 1 ? "order" : "orders"}
          </p>
        )}
      </CardHeader>
      <CardContent className="px-2">
        {orders.isPending && <Loading label="Loading orders" />}
        {orders.isError && (
          <LoadError
            message={orders.data ? "Could not refresh. This list may be out of date." : "Could not load your orders."}
            onRetry={() => orders.refetch()}
          />
        )}
        {count === 0 && <p className="px-2 py-6 text-center text-sm text-muted-foreground">No orders yet.</p>}
        <ul>
          {orders.data?.map((order) => (
            <li key={order.id} className="border-t first:border-t-0">
              <Link
                to={`/orders/${order.id}`}
                ref={order.id === from ? focus : undefined}
                className="flex min-h-14 items-center gap-3 rounded-md px-2 py-2 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{order.item}</span>
                  <span className="block text-xs text-muted-foreground">{order.id}</span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className="text-sm tabular-nums">{money(order.total)}</span>
                  <Status status={order.status} />
                </span>
                <span aria-hidden="true" className="text-muted-foreground">
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function OrderDetail({ onAsk }: Pick<Props, "onAsk">) {
  const { id = "" } = useParams();
  const order = useQuery({ queryKey: ["orders", id], queryFn: () => api<Order>(`/api/orders/${id}`) });

  return (
    <Card>
      <CardHeader>
        <Button asChild variant="link" size="sm" className="-ml-1 h-8 px-1 text-muted-foreground">
          <Link to="/" state={{ from: id }}>
            <span aria-hidden="true">‹</span> All orders
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        {order.isPending && <Loading label="Loading the order" />}
        {order.isError && (
          <LoadError
            message={order.data ? "Could not refresh. This order may be out of date." : "Could not load this order."}
            onRetry={() => order.refetch()}
            focusRetry={!!order.data}
          />
        )}
        {order.data && <Summary order={order.data} stale={order.isError} onAsk={onAsk} />}
      </CardContent>
    </Card>
  );
}

function Summary({ order, stale, onAsk }: { order: Order; stale: boolean } & Pick<Props, "onAsk">) {
  const money = useMoney();
  const queries = useQueryClient();
  // null until asked, so focus moves only after the user has touched the refund.
  const [confirming, setConfirming] = useState<boolean | null>(null);
  const refund = useMutation({
    mutationFn: () => api<Order>(`/api/orders/${order.id}/refund`, { method: "POST" }),
    // The answer is the refunded order: show it now, so a failed reload never offers the refund again.
    onSuccess: (refunded) => {
      queries.setQueryData(["orders", order.id], refunded);
      queries.setQueryData<Order[]>(["orders"], (list) => list?.map((o) => (o.id === refunded.id ? refunded : o)));
      void queries.invalidateQueries({ queryKey: ["orders"] });
    },
    // The refund may have gone through with only its answer lost: stay pending until the order is read again.
    onError: () => queries.invalidateQueries({ queryKey: ["orders"] }),
  });
  const [askFailed, setAskFailed] = useState(false);
  const askAbout = async () => {
    setAskFailed(false);
    try {
      await onAsk(order);
    } catch {
      setAskFailed(true);
    }
  };
  const ask = (
    <Button onClick={askAbout} className="flex-1">
      Ask about this order
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1
            ref={stale ? undefined : focus}
            tabIndex={-1}
            className="text-lg font-semibold tracking-tight break-words outline-none"
          >
            {order.item}
          </h1>
          <p className="text-sm text-muted-foreground">Order {order.id}</p>
        </div>
        <Status status={order.status} />
      </div>
      <p className="text-3xl font-semibold tabular-nums">{money(order.total)}</p>
      {refund.isError && order.status !== "refunded" && (
        <p role="alert" className="text-sm text-destructive">
          Could not confirm the refund. Check the order's status before trying again.
        </p>
      )}
      {askFailed && (
        <p role="alert" className="text-sm text-destructive">
          Could not ask about this order. Try again.
        </p>
      )}
      {order.status === "refunded" ? (
        <>
          <p
            role="status"
            ref={refund.isIdle ? undefined : focus}
            tabIndex={-1}
            className="text-sm text-muted-foreground outline-none"
          >
            {money(order.total)} was refunded to the customer.
          </p>
          <div className="flex">{ask}</div>
        </>
      ) : stale ? null : confirming ? (
        <fieldset className="flex flex-col gap-3 rounded-lg border p-3">
          <legend className="sr-only">Confirm the refund</legend>
          <p className="text-sm">Refund {money(order.total)} to the customer? This cannot be undone.</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              ref={focus}
              disabled={refund.isPending}
              onClick={() => {
                setConfirming(false);
                refund.reset();
              }}
            >
              Cancel
            </Button>
            <Button variant="destructive" disabled={refund.isPending} onClick={() => refund.mutate()}>
              {refund.isPending ? "Refunding…" : "Confirm refund"}
            </Button>
          </div>
        </fieldset>
      ) : (
        <div className="flex flex-wrap gap-2">
          {ask}
          <Button
            variant="outline"
            className="max-[420px]:w-full"
            ref={confirming === false ? focus : undefined}
            onClick={() => setConfirming(true)}
          >
            Refund order
          </Button>
        </div>
      )}
    </div>
  );
}
