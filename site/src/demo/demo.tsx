// The example's OrdersPage and providers, imported unchanged. Only the network is a stand-in.
import { createRoot } from "react-dom/client";
import { Providers } from "@/mcp/providers";
import { OrdersPage } from "@/pages/OrdersPage";
import { createOrdersApi } from "./api.js";
import "./demo.css";
import type { FromDemo, ToDemo } from "./messages.js";
import { play, stop } from "./play.js";

const api = createOrdersApi(window.location.hash.slice(1) || undefined);
window.fetch = async (input, init) => {
  const request = new Request(input, init);
  // Long enough to see the component's own loading state.
  await new Promise((resolve) => setTimeout(resolve, 350));
  const { status, body } = api(request.method, new URL(request.url).pathname);
  return Response.json(body, { status });
};

const tell = (message: FromDemo) => window.parent.postMessage(message, window.location.origin);
window.addEventListener("message", ({ origin, source, data }: MessageEvent<ToDemo>) => {
  if (origin !== window.location.origin || source !== window.parent) return;
  if (data.type === "theme") document.documentElement.classList.toggle("dark", data.dark);
  if (data.type === "play") void play(data.what, data.calm);
});
for (const type of ["pointerdown", "keydown"] as const) {
  window.addEventListener(
    type,
    (event) => {
      if (!event.isTrusted) return;
      stop();
      tell({ type: "touch" });
    },
    { capture: true },
  );
}

const root = document.getElementById("root") as HTMLElement;
new ResizeObserver(() => tell({ type: "size", height: Math.ceil(root.getBoundingClientRect().height) })).observe(root);
createRoot(root).render(
  <Providers>
    <OrdersPage title="Your orders" onAsk={(order) => tell({ type: "ask", order })} />
  </Providers>,
);
tell({ type: "ready" });
