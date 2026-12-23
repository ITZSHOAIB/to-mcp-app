import type { Booking } from "../seats/api.js";

/** What the framed component tells the page around it. `touch` means a real person used it. */
export type FromDemo =
  { type: "ready" } | { type: "touch" } | { type: "size"; height: number } | { type: "ask"; booking: Booking };
/** What the page tells the framed component. `play` books two seats with its own buttons, as a person would. */
export type ToDemo = { type: "theme"; dark: boolean } | { type: "play"; calm: boolean };
