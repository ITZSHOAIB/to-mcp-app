import { describe, expect, it } from "vitest";
import { compileRoutes, matchRoute } from "./routes.server.js";

const routes = compileRoutes("orders", [
  { route: "GET /api/orders", query: ["status", "page"] },
  { route: "GET /api/orders/:id" },
]);

const get = (path: string, query: [string, string][] = []) => matchRoute(routes, { method: "GET", path, query });

describe("matchRoute", () => {
  it("matches a declared route and returns its params", () => {
    expect(get("/api/orders/A-100")).toMatchObject({ route: { id: "GET /api/orders/:id" }, params: { id: "A-100" } });
  });

  it("accepts params made of letters, digits and ._~-", () => {
    expect(get("/api/orders/a.B_9~-z")?.params).toEqual({ id: "a.B_9~-z" });
  });

  it("denies a path no route declares", () => {
    expect(get("/api/customers")).toBeUndefined();
  });

  it.each(["POST", "PUT", "PATCH", "DELETE", "HEAD", "get"])(
    "denies %s, since only GET routes exist so far",
    (method) => {
      expect(matchRoute(routes, { method, path: "/api/orders/A-100", query: [] })).toBeUndefined();
    },
  );

  // Rejected before matching, because path-to-regexp decodes params after it matches (ADR 0009).
  it.each([
    ["an encoded slash", "/api/orders/..%2Fadmin"],
    ["a lower-case encoded slash", "/api/orders/a%2fb"],
    ["an encoded backslash", "/api/orders/a%5Cb"],
    ["a backslash", "/api/orders/a\\b"],
    ["an encoded percent", "/api/orders/%252e%252e"],
    ["encoded dots", "/api/orders/%2e%2e"],
    ["a dot-dot segment", "/api/orders/../orders/1"],
    ["a dot segment", "/api/./orders"],
    ["a double slash", "/api//orders"],
    ["a semicolon", "/api/orders/1;jsessionid=x"],
    ["a question mark", "/api/orders?status=open"],
    ["a hash", "/api/orders#top"],
    ["a NUL", "/api/orders/a%00b"],
    ["a control character", "/api/orders/a\u0007b"],
    ["a space", "/api/orders/a b"],
    ["a relative path", "api/orders"],
    ["a malformed percent escape", "/api/orders/%zz"],
    ["a truncated UTF-8 escape", "/api/orders/%E0%A4%A"],
  ])("denies a path with %s", (_, path) => {
    expect(get(path)).toBeUndefined();
  });

  it.each([
    ["another case", "/API/orders/1"],
    ["a trailing slash", "/api/orders/1/"],
  ])("denies a path in %s", (_, path) => {
    expect(get(path)).toBeUndefined();
  });

  it.each([
    ["too long", `/api/orders/${"a".repeat(201)}`],
    ["encoded characters outside ._~-", "/api/orders/a%20b"],
    ["only a dot", "/api/orders/."],
  ])("denies a param that is %s", (_, path) => {
    expect(get(path)).toBeUndefined();
  });

  it("passes the query keys a route allows", () => {
    expect(
      get("/api/orders", [
        ["status", "open"],
        ["page", "2"],
      ])?.query,
    ).toEqual([
      ["status", "open"],
      ["page", "2"],
    ]);
  });

  it("denies a query key the route does not allow", () => {
    expect(get("/api/orders", [["admin", "1"]])).toBeUndefined();
    expect(get("/api/orders/A-100", [["status", "open"]])).toBeUndefined();
  });

  it("denies a repeated query key", () => {
    expect(
      get("/api/orders", [
        ["status", "open"],
        ["status", "closed"],
      ]),
    ).toBeUndefined();
  });
});

describe("compileRoutes", () => {
  it.each([
    ["a write route", "POST /api/orders"],
    ["no method", "/api/orders"],
    ["no path", "GET"],
    ["a path without a leading slash", "GET api/orders"],
    ["extra words", "GET /api/orders now"],
    ["a broken pattern", "GET /api/orders/:"],
  ])("refuses %s, naming the app", (_, route) => {
    expect(() => compileRoutes("orders", [{ route }])).toThrow(/orders/);
  });
});
