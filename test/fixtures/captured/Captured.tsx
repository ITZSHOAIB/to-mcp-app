// A plain component whose module takes hold of `fetch` and `XMLHttpRequest` as it loads, the way an API
// client created at import time does. globalThis: the build also imports this in Node, which has no window.
import { useEffect, useState } from "react";

const send = globalThis.fetch;
const Xhr = globalThis.XMLHttpRequest;

export function Captured({ heading }: { heading: string }) {
  const [orders, setOrders] = useState<string[]>([]);
  const [order, setOrder] = useState<string>("");

  useEffect(() => {
    send("/api/orders?status=open")
      .then((response) => response.json())
      .then(setOrders, (error) => setOrder(`List failed: ${error}`));
    const xhr = new Xhr();
    xhr.open("GET", "/api/orders/A-100");
    xhr.onload = () => setOrder(`${xhr.status} ${xhr.responseText}`);
    xhr.onerror = () => setOrder("Order failed");
    xhr.send();
  }, []);

  return (
    <section>
      <h1>{heading}</h1>
      <ul>
        {orders.map((id) => (
          <li key={id}>{id}</li>
        ))}
      </ul>
      <output>{order}</output>
    </section>
  );
}
