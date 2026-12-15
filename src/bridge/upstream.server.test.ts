import { describe, expect, it } from "vitest";
import { upstream } from "./upstream.server.js";

describe("upstream", () => {
  it("joins the base, the pattern and the params, with the query", () => {
    expect(upstream("https://api.example.com", "/orders/:id", { id: "A-100" }, [["expand", "items"]]).href).toBe(
      "https://api.example.com/orders/A-100?expand=items",
    );
    expect(upstream("https://api.example.com", "/orders", {}, { status: "open" }).href).toBe(
      "https://api.example.com/orders?status=open",
    );
  });

  it("keeps the base's path prefix, with or without a trailing slash", () => {
    expect(upstream("https://api.example.com/v1/", "/orders/:id", { id: "1" }).pathname).toBe("/v1/orders/1");
    expect(upstream("https://api.example.com/v1", "/orders/:id", { id: "1" }).pathname).toBe("/v1/orders/1");
  });

  it.each([
    ["a slash", "a/b", "/v1/orders/a%2Fb"],
    ["an encoded slash", "a%2Fb", "/v1/orders/a%252Fb"],
    ["a question mark", "a?x=1", "/v1/orders/a%3Fx%3D1"],
    ["a hash", "a#x", "/v1/orders/a%23x"],
    ["a backslash", "a\\b", "/v1/orders/a%5Cb"],
  ])("encodes %s in a param, so it cannot change the path's shape", (_, id, path) => {
    const url = upstream("https://api.example.com/v1", "/orders/:id", { id });
    expect(url.pathname).toBe(path);
    expect(url.search).toBe("");
    expect(url.origin).toBe("https://api.example.com");
  });

  it.each([".", ".."])("refuses the param %s, which would climb out of the route's path", (id) => {
    expect(() => upstream("https://api.example.com/v1", "/orders/:id", { id })).toThrow(/to-mcp-app/);
  });

  it("refuses a pattern that reaches another origin", () => {
    expect(() => upstream("https://api.example.com", "//evil.example/x", {})).toThrow(/escaped/);
  });

  it("refuses a pattern that leaves the base's path prefix", () => {
    expect(() => upstream("https://api.example.com/v1", "/../admin", {})).toThrow(/escaped/);
  });

  it.each(["ftp://api.example.com", "file:///etc", "javascript:alert(1)", "https://user:pw@api.example.com"])(
    "refuses the base %s",
    (base) => {
      expect(() => upstream(base, "/orders", {})).toThrow(/to-mcp-app/);
    },
  );

  it("refuses a param that the pattern needs and is missing", () => {
    expect(() => upstream("https://api.example.com", "/orders/:id", {})).toThrow(/id/);
  });
});
