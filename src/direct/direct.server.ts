// Direct fetch on the server (ADR 0012): each host's sandbox origin, which an upstream's CORS rule must name.
import { createHash } from "node:crypto";

export type SandboxOrigins = {
  /** `_meta.ui.domain` for Claude, which otherwise gives a View a new origin in every conversation. */
  claudeDomain: string;
  claude: string;
  /** ChatGPT's own, whatever `ui.domain` says. */
  chatgpt: string;
};

/** The hosts hash the server's URL exactly as it was given to them: a trailing slash makes another origin. */
export function sandboxOrigins(serverUrl: string): SandboxOrigins {
  const hash = createHash("sha256").update(serverUrl).digest("hex").slice(0, 32);
  const claudeDomain = `${hash}.claudemcpcontent.com`;
  return {
    claudeDomain,
    claude: `https://${claudeDomain}`,
    chatgpt: `https://mcp-endpoint-${hash}.web-sandbox.oaiusercontent.com`,
  };
}

// URL parsing drops white space and control characters the hosts would hash, so the origins would be wrong.
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what this refuses.
const UNSENDABLE = /[\s\u0000-\u001f\u007f]/;

/** The server URL, checked: the origins are only right for the URL the host was given. */
export function checkServerUrl(serverUrl: string | undefined, apps: string[]): string {
  if (serverUrl === undefined) {
    throw new Error(
      `to-mcp-app: ${apps.map((app) => `"${app}"`).join(", ")} use network.direct, so registerApps needs serverUrl: the URL hosts connect to, exactly as you give it to them.`,
    );
  }
  const url = URL.canParse(serverUrl) ? new URL(serverUrl) : undefined;
  if (
    !url ||
    UNSENDABLE.test(serverUrl) ||
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    url.username ||
    url.password
  ) {
    throw new Error(
      "to-mcp-app: serverUrl must be the http(s) URL hosts connect to, without credentials, spaces or line breaks.",
    );
  }
  return serverUrl;
}

// Per process, not per registerApps call: a server is often built for every request.
const printed = new Set<string>();

/** Tells the developer, once, which origins to allow. To stderr: on a stdio server, stdout is the MCP channel. */
export function printOrigins(serverUrl: string, direct: Record<string, string[]>) {
  if (printed.has(serverUrl)) return;
  printed.add(serverUrl);
  const { claude, chatgpt } = sandboxOrigins(serverUrl);
  // As given, since that is what was hashed, but without the query or fragment, which can hold a key.
  const shown = serverUrl.split(/[?#]/)[0];
  const upstreams = [...new Set(Object.values(direct).flat())].join(", ");
  console.warn(
    `to-mcp-app: Views of ${shown} fetch ${upstreams} directly. Allow exactly these origins in CORS, with no credentials:\n` +
      `  Claude:  ${claude}\n  ChatGPT: ${chatgpt}`,
  );
}
