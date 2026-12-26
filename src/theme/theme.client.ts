// applyHostTheme(): makes the View look like the host. The SDK applies the host's variables,
// fonts and color-scheme; this adds the shadcn variables and shadcn's `dark` class.
import {
  type App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps";
import { shadcnVariables } from "./theme.contract.js";

/** Applies a connected host's theme to the document, now and each time the host changes it. */
export function applyHostTheme(host: App) {
  const sent = new Set<string>();
  const style = document.head.appendChild(document.createElement("style"));
  const apply = ({ theme, styles }: Partial<McpUiHostContext>) => {
    if (theme) {
      applyDocumentTheme(theme);
      document.documentElement.classList.toggle("dark", theme === "dark");
    }
    if (styles?.variables) applyHostStyleVariables(styles.variables);
    if (styles?.css?.fonts) applyHostFonts(styles.css.fonts);
    for (const [name, value] of Object.entries(styles?.variables ?? {})) {
      if (value !== undefined) sent.add(name);
    }
    style.textContent = shadcnVariables(sent);
  };
  apply(host.getHostContext() ?? {});
  host.addEventListener("hostcontextchanged", apply);
}
