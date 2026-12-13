// useHostTheme(): makes the View look like the host. The SDK applies the host's variables,
// fonts and color-scheme; this adds the shadcn variables and shadcn's `dark` class.
import type { App, McpUiHostContext } from "@modelcontextprotocol/ext-apps";
import { useHostStyles } from "@modelcontextprotocol/ext-apps/react";
import { useEffect } from "react";
import { shadcnVariables } from "./theme.contract.js";

/** Applies the host's theme to the View. Off (`enabled: false`) leaves the document alone. */
export function useHostTheme(app: App | null, enabled: boolean) {
  const host = enabled ? app : null;
  useHostStyles(host, host?.getHostContext());

  useEffect(() => {
    if (!host) return;
    const sent = new Set<string>();
    const style = document.head.appendChild(document.createElement("style"));
    const apply = (context: Partial<McpUiHostContext>) => {
      if (context.theme) document.documentElement.classList.toggle("dark", context.theme === "dark");
      for (const [name, value] of Object.entries(context.styles?.variables ?? {})) {
        if (value !== undefined) sent.add(name);
      }
      style.textContent = shadcnVariables(sent);
    };
    apply(host.getHostContext() ?? {});
    host.addEventListener("hostcontextchanged", apply);
    return () => {
      host.removeEventListener("hostcontextchanged", apply);
      style.remove();
    };
  }, [host]);
}
