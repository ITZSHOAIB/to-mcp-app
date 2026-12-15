// A plain component that loads its own data, the way it would on its own site: `fetch` for the list,
// a raw XMLHttpRequest (what axios uses in browsers) for one order. It knows nothing about MCP.
import { useEffect, useState } from "react";

type Loaded = { status: number; text: string; headers: string };

function get(path: string): Promise<Loaded> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", path);
    xhr.setRequestHeader("accept", "application/json");
    xhr.onload = () =>
      resolve({ status: xhr.status, text: xhr.responseText, headers: xhr.getAllResponseHeaders().trim() });
    xhr.onerror = () => reject(new TypeError("Failed to fetch"));
    xhr.send();
  });
}

export function Orders({ heading }: { heading: string }) {
  const [orders, setOrders] = useState<string[]>([]);
  const [shown, setShown] = useState<string>("");

  useEffect(() => {
    // The component's own credentials: the bridge drops them, and the server's forward hook adds its own.
    fetch("/api/orders?status=open", { headers: { authorization: "Bearer view-token", accept: "application/json" } })
      .then((response) => response.json())
      .then(setOrders, (error) => setShown(`List failed: ${error}`));
  }, []);

  const open = (path: string) =>
    get(path).then(
      (loaded) => setShown(`${loaded.status} ${loaded.text} | ${loaded.headers}`),
      (error) => setShown(`Failed: ${error}`),
    );

  return (
    <section>
      <h1>{heading}</h1>
      <ul>
        {orders.map((id) => (
          <li key={id}>{id}</li>
        ))}
      </ul>
      <button type="button" onClick={() => open("/api/orders/A-100")}>
        Open A-100
      </button>
      <button type="button" onClick={() => open("/api/orders/Z-404")}>
        Open missing
      </button>
      <button
        type="button"
        onClick={() =>
          fetch("/api/orders/A-100/refund", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ reason: "late" }),
          }).then(
            async (response) => setShown(`Refund ${response.status} ${await response.text()}`),
            (error: Error) => setShown(`Refund failed: ${error.name}: ${error.message}`),
          )
        }
      >
        Refund A-100
      </button>
      {/* No route declares DELETE, so the bridge refuses it before it reaches the API. */}
      <button
        type="button"
        onClick={() =>
          fetch("/api/orders/A-100", { method: "DELETE" }).then(
            (response) => setShown(`Delete ${response.status}`),
            (error: Error) => setShown(`Delete failed: ${error.name}: ${error.message}`),
          )
        }
      >
        Delete A-100
      </button>
      <button
        type="button"
        onClick={() =>
          fetch("/api/customers").then(
            (response) => setShown(`Customers ${response.status}`),
            (error: Error) => setShown(`Customers failed: ${error.name}: ${error.message}`),
          )
        }
      >
        Load customers
      </button>
      <output>{shown}</output>
    </section>
  );
}
