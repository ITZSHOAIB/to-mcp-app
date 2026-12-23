// One running copy of the example's OrdersPage. It sits over whichever slot is active and never reloads
// when the place changes, so what you did in one place is still there in the other.
import { type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Order } from "../demo/api.js";
import type { FromDemo, ToDemo } from "../demo/messages.js";

export type Place = "app" | "chat";
const money = new Intl.NumberFormat("en", { style: "currency", currency: "EUR" });

export type Stage = {
  ref: RefObject<HTMLDivElement | null>;
  place: Place;
  go: (place: Place) => void;
  asked: Order[];
  restart: () => void;
  height: number;
  frame: ReactNode;
};

export function useStage(dark: (place: Place) => boolean): Stage {
  const ref = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLDivElement>(null);
  const iframe = useRef<HTMLIFrameElement>(null);
  const [place, setPlace] = useState<Place>("app");
  const [moving, setMoving] = useState(false);
  const [height, setHeight] = useState(184);
  const [asked, setAsked] = useState<Order[]>([]);
  const [run, setRun] = useState(0);
  const isDark = dark(place);

  const theme = useCallback(() => {
    const message: ToDemo = { type: "theme", dark: isDark };
    iframe.current?.contentWindow?.postMessage(message, window.location.origin);
  }, [isDark]);
  useEffect(theme, [theme]);

  const placeRef = useRef(place);
  placeRef.current = place;
  useEffect(() => {
    const listen = ({ origin, source, data }: MessageEvent<FromDemo>) => {
      if (origin !== window.location.origin || source !== iframe.current?.contentWindow) return;
      if (data.type === "size") setHeight(data.height);
      if (data.type === "ask" && placeRef.current === "chat") setAsked((all) => [...all.slice(-1), data.order]);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, []);

  useLayoutEffect(() => {
    const stage = ref.current;
    const slot = stage?.querySelector<HTMLElement>(`[data-slot="${place}"]`);
    if (!stage || !slot) return;
    const align = () => {
      const from = stage.getBoundingClientRect();
      const to = slot.getBoundingClientRect();
      live.current?.style.setProperty("width", `${to.width}px`);
      live.current?.style.setProperty("translate", `${to.left - from.left}px ${to.top - from.top}px`);
    };
    align();
    const watch = new ResizeObserver(align);
    for (const element of [stage, slot]) watch.observe(element);
    return () => watch.disconnect();
  }, [place]);

  useEffect(() => {
    if (!moving) return;
    const timer = setTimeout(() => setMoving(false), 750);
    return () => clearTimeout(timer);
  }, [moving]);

  return {
    ref,
    place,
    go: (next) => {
      if (next === place) return;
      setMoving(true);
      setPlace(next);
    },
    asked,
    restart: () => {
      setAsked([]);
      setRun(run + 1);
    },
    height,
    frame: (
      <div ref={live} className="live" data-moving={moving || undefined} data-place={place}>
        <div className="live-card">
          <iframe
            key={run}
            ref={iframe}
            onLoad={theme}
            title="The orders component, running with sample data"
            src={`${import.meta.env.BASE_URL}demo.html`}
            style={{ height }}
          />
        </div>
      </div>
    ),
  };
}

export function Slot({ stage, place }: { stage: Stage; place: Place }) {
  return <div className="slot" data-slot={place} style={{ height: stage.height }} />;
}

export function PlaceControl({ stage }: { stage: Stage }) {
  return (
    <div className="stage-controls">
      <fieldset className="places">
        <legend className="sr-only">Where the component runs</legend>
        {(["app", "chat"] as const).map((place) => (
          <label key={place}>
            <input
              type="radio"
              name="place"
              className="sr-only"
              checked={stage.place === place}
              onChange={() => stage.go(place)}
            />
            <span>{place === "app" ? "Your app" : "In a chat"}</span>
          </label>
        ))}
      </fieldset>
      <button type="button" className="quiet" onClick={stage.restart}>
        Reset orders
      </button>
    </div>
  );
}

export function AppWindow({ stage }: { stage: Stage }) {
  return (
    <div className="window window-app" data-active={stage.place === "app" || undefined}>
      <div className="window-bar">
        <span className="address">shop.example.com/orders</span>
      </div>
      <div className="app-body">
        <div className="app-nav" aria-hidden="true">
          <b>Shop</b>
          <span data-on>Orders</span>
          <span>Products</span>
          <span>Customers</span>
        </div>
        <Slot stage={stage} place="app" />
      </div>
    </div>
  );
}

export function ChatWindow({ stage }: { stage: Stage }) {
  return (
    <div className="window window-chat" data-active={stage.place === "chat" || undefined}>
      <div className="window-bar">
        <span>Simulated chat</span>
      </div>
      <div className="chat-body">
        <p className="said">Show me my orders</p>
        <Slot stage={stage} place="chat" />
        <div aria-live="polite" className="replies">
          {stage.asked.map((order, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the same order can be asked about twice.
            <div key={index} className="fresh">
              <p className="said">Tell me about order {order.id}.</p>
              <p className="answer">
                Order {order.id} is a {order.item.toLowerCase()} for {money.format(order.total)}.{" "}
                {order.status === "paid" ? "It is paid." : "It was refunded."}
              </p>
            </div>
          ))}
        </div>
        <div className="composer" aria-hidden="true">
          Reply
        </div>
      </div>
    </div>
  );
}
