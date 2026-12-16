import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compileRoutes, matchRoute } from "./routes.server.js";

const routes = compileRoutes("orders", [
  { route: "GET /api/orders", query: ["status", "page"] },
  { route: "GET /api/orders/:id" },
  { route: "POST /api/orders/:id/refund", write: true },
  { route: "DELETE /api/orders/:id", write: true },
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

  it("carries HEAD on a GET route, with its params and query keys", () => {
    expect(matchRoute(routes, { method: "HEAD", path: "/api/orders/A-100", query: [] })?.params).toEqual({
      id: "A-100",
    });
  });

  it.each(["PUT", "PATCH", "OPTIONS", "get", "head", "post"])("denies %s, a method no route declares", (method) => {
    expect(matchRoute(routes, { method, path: "/api/orders/A-100", query: [] })).toBeUndefined();
  });

  it("denies a write method on a path that only has a GET route", () => {
    expect(matchRoute(routes, { method: "POST", path: "/api/orders", query: [] })).toBeUndefined();
    expect(matchRoute(routes, { method: "DELETE", path: "/api/orders", query: [] })).toBeUndefined();
  });

  it("denies GET on a path that only has a write route", () => {
    expect(get("/api/orders/A-100/refund")).toBeUndefined();
  });

  it("matches a write route by its method and path, and says it is a write", () => {
    const post = matchRoute(routes, { method: "POST", path: "/api/orders/A-100/refund", query: [] });
    expect(post).toMatchObject({ route: { id: "POST /api/orders/:id/refund", write: true }, params: { id: "A-100" } });
    const del = matchRoute(routes, { method: "DELETE", path: "/api/orders/A-100", query: [] });
    expect(del).toMatchObject({ route: { id: "DELETE /api/orders/:id", write: true } });
    expect(get("/api/orders/A-100")?.route.write).toBe(false);
  });

  it("applies the path and query rules to write routes too", () => {
    const post = (path: string, query: [string, string][] = []) => matchRoute(routes, { method: "POST", path, query });
    expect(post("/api/orders/..%2Fadmin/refund")).toBeUndefined();
    expect(post("/api/orders/A-100/refund", [["force", "1"]])).toBeUndefined();
  });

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
    ["a write method without write: true", "POST /api/orders"],
    ["DELETE without write: true", "DELETE /api/orders/:id"],
    ["a method that is neither GET nor a write method", "HEAD /api/orders"],
    ["a lower-case method", "get /api/orders"],
    ["no method", "/api/orders"],
    ["no path", "GET"],
    ["a path without a leading slash", "GET api/orders"],
    ["extra words", "GET /api/orders now"],
    ["a broken pattern", "GET /api/orders/:"],
  ])("refuses %s, naming the app", (_, route) => {
    expect(() => compileRoutes("orders", [{ route }])).toThrow(/orders/);
  });

  it("refuses write: true on a GET route, which cannot change data", () => {
    expect(() => compileRoutes("orders", [{ route: "GET /api/orders", write: true }])).toThrow(/orders.*GET/);
  });

  it("refuses a route declared twice, so the table has one reading", () => {
    expect(() => compileRoutes("orders", [{ route: "GET /api/orders" }, { route: "GET /api/orders" }])).toThrow(
      /orders.*twice/,
    );
  });
});

describe("ReDoS", () => {
  it("runs on path-to-regexp 9.0.1 or later, which has no known ReDoS", () => {
    // <package>/dist/index.js, so the package's own package.json is two folders up.
    const entry = createRequire(import.meta.url).resolve("path-to-regexp");
    const { version } = JSON.parse(readFileSync(join(entry, "..", "..", "package.json"), "utf8"));
    const [major = 0, minor = 0, patch = 0] = String(version).split(".").map(Number);
    expect(major * 1e6 + minor * 1e3 + patch).toBeGreaterThanOrEqual(9_000_001);
  });

  it("matches a long path made to backtrack in well under a second", () => {
    // Two params in one segment, the shape of the path-to-regexp ReDoS advisories, with the longest path the tool takes.
    const twoParams = compileRoutes("orders", [{ route: "GET /api/:from-:to" }]);
    const path = `/api/${"-".repeat(2040)}x`;
    const started = performance.now();
    matchRoute(twoParams, { method: "GET", path, query: [] });
    expect(performance.now() - started).toBeLessThan(100);
  });
});
