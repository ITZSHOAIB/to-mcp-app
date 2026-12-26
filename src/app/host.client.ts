// useHost(): how a component inside a View reaches the host (ADR 0014).
import type { App } from "@modelcontextprotocol/ext-apps";
import { createContext, useContext } from "react";

export const HostContext = createContext<App | null>(null);

/**
 * The View's connected ext-apps `App`, or `null` outside a View, as in the component's own app. Use it for display
 * modes, links, downloads and the host's context. Listen with `addEventListener`: setting an `on...` handler replaces
 * the View's own, which stops its props updating.
 */
export function useHost(): App | null {
  return useContext(HostContext);
}
