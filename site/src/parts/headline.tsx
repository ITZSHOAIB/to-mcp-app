// Two headlines that take turns with the demo's scenes: what you do, then what people get.
import app from "../assets/app.webp";
import type { Place } from "./tour.js";

export function Headline({ place }: { place: Place }) {
  return (
    <h1>
      <span className="sr-only">Turn your component into an MCP App. Ask for it in a chat. It opens right there.</span>
      <span className="say say-select" data-on={place === "app" || undefined} aria-hidden="true">
        <span>
          Turn your{" "}
          <em>
            component
            <code>{"<SeatPicker />"}</code>
            <i />
            <i />
            <i />
            <i />
          </em>
        </span>
        <span>into an MCP App.</span>
      </span>
      <span className="say say-message" data-on={place === "chat" || undefined} aria-hidden="true">
        <span>
          <em>Ask for it in a chat.</em>
        </span>
        <span>
          <img src={app} alt="" /> It opens right there.
        </span>
      </span>
    </h1>
  );
}
