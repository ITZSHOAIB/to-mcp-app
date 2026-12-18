// Direct fetch on the server: each host's sandbox origin, from the server's exact URL (ADR 0012).
import { describe, expect, it } from "vitest";
import { sandboxOrigins } from "./direct.server.js";

describe("sandboxOrigins", () => {
  it("matches the values Claude's and OpenAI's docs give for https://example.com/mcp", () => {
    expect(sandboxOrigins("https://example.com/mcp")).toEqual({
      claudeDomain: "c3d80a4ed901ee05b21755a88273b4a4.claudemcpcontent.com",
      claude: "https://c3d80a4ed901ee05b21755a88273b4a4.claudemcpcontent.com",
      chatgpt: "https://mcp-endpoint-c3d80a4ed901ee05b21755a88273b4a4.web-sandbox.oaiusercontent.com",
    });
  });

  it("hashes the URL exactly as given, because the hosts do: a trailing slash is another origin", () => {
    expect(sandboxOrigins("https://example.com/mcp/").claude).not.toBe(
      sandboxOrigins("https://example.com/mcp").claude,
    );
  });
});
