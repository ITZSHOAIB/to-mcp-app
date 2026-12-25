// Sign-in: what a tool declares about it, and how server code asks the host for it (ADR 0016). The library keeps
// no tokens and checks none: the developer's server does both (ADR 0007).
import type { CallToolResult } from "@modelcontextprotocol/server";

/** One way a tool may be called, as ChatGPT reads it. Declaring it enforces nothing: check the token yourself. */
export type SecurityScheme = { type: "noauth" } | { type: "oauth2"; scopes?: string[] };

export type AuthChallenge = {
  /** The URL of your server's protected resource metadata. */
  resourceMetadata: string;
  /** Shown to the user. No quotes, backslashes or line breaks. */
  description: string;
  /** `insufficient_scope` for a signed-in user who needs more; `invalid_token` otherwise. */
  error?: "invalid_token" | "insufficient_scope";
  /** The scopes needed, separated by spaces. */
  scope?: string;
};

/**
 * Throw it from `open`, an action, `getUserId`, `allow` or `forward` to have the host sign the user in. The tool
 * result carries the challenge in `_meta["mcp/www_authenticate"]`, which ChatGPT reads. Claude reads only an HTTP
 * 401 or 403, which your server sends before the tool runs.
 */
export class AuthRequired extends Error {
  override readonly name = "AuthRequired";
  /** The `Bearer` challenge, in `WWW-Authenticate` form. */
  readonly challenge: string;

  constructor({ resourceMetadata, description, error = "invalid_token", scope }: AuthChallenge) {
    super(description);
    const params = { resource_metadata: resourceMetadata, error, error_description: description, scope };
    this.challenge = `Bearer ${Object.entries(params)
      .flatMap(([name, value]) => (value === undefined ? [] : [`${name}="${quotable(name, value)}"`]))
      .join(", ")}`;
  }
}

function quotable(name: string, value: string) {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what this refuses.
  if (/["\\\u0000-\u001f\u007f]/.test(value)) {
    throw new Error(`to-mcp-app: the ${name} of a challenge cannot hold a quote, a backslash or a control character.`);
  }
  return value;
}

/** The tool result that asks the host to sign the user in. `text` is what the model reads. */
export const signInResult = (error: AuthRequired, text: string = error.message): CallToolResult => ({
  isError: true,
  content: [{ type: "text", text }],
  _meta: { "mcp/www_authenticate": [error.challenge] },
});
