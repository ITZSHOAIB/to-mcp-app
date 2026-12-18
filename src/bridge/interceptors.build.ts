// Three fixes to @mswjs/interceptors, made to its source while a View is built (ADR 0008). Not a pnpm patch:
// that would fix this repo only, never an app's build. The pin is exact; on an upgrade, drop what upstream fixed.
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { normalizePath, type Plugin } from "vite";
import { VIRTUAL_BASE } from "./bridge.contract.js";

// An about:srcdoc document has no URL to resolve against, and `new URL("/api", "about:srcdoc")` throws.
const BASE = `(location.protocol === "about:" ? ${JSON.stringify(VIRTUAL_BASE)} : location.href)`;

/** Each is a piece of the library's browser code and what takes its place. Each must be found exactly once. */
const FIXES: [from: string, to: string][] = [
  // Relative URLs given to fetch, then to XHR.
  ["new URL(input, location.href) : input", `new URL(input, ${BASE}) : input`],
  ["return new URL(url.toString(), location.href);", `return new URL(url.toString(), ${BASE});`],
  // An XHR blob built from the body decoded as text, which destroys binary data.
  ["new Blob([this.responseBufferToText()]", "new Blob([toArrayBuffer(this.responseBuffer)]"],
];

export function fixInterceptors(): Plugin {
  // This package's own copy: one an app brings for itself is left alone.
  const entry = createRequire(import.meta.url).resolve("@mswjs/interceptors"); // <root>/lib/node/index.js
  const browser = `${normalizePath(dirname(dirname(realpathSync(entry))))}/browser/`;
  const found = FIXES.map(() => 0);
  return {
    name: "to-mcp-app:interceptors",
    enforce: "pre",
    buildStart() {
      found.fill(0);
    },
    transform(code, id) {
      if (!normalizePath(id).startsWith(browser)) return;
      let fixed = code;
      FIXES.forEach(([from, to], i) => {
        const parts = fixed.split(from);
        found[i] = (found[i] ?? 0) + parts.length - 1;
        fixed = parts.join(to);
      });
      return fixed === code ? undefined : { code: fixed, map: null };
    },
    buildEnd(error) {
      if (!error && found.some((count) => count !== 1)) {
        this.error(
          "to-mcp-app: @mswjs/interceptors is not the pinned version this package fixes; reinstall its dependencies.",
        );
      }
    },
  };
}
