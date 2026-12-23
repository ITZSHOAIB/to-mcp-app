import type { Order } from "./api.js";

/** What the framed component tells the page around it. */
export type FromDemo = { type: "size"; height: number } | { type: "ask"; order: Order };
/** What the page tells the framed component. */
export type ToDemo = { type: "theme"; dark: boolean };
