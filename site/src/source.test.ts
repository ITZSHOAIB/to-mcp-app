import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { compileRoutes, matchRoute } from "../../src/bridge/routes.server.js";
import { BUILD_SERVER, CONFIG_PARTS, REQUESTS, ROUTES } from "./content.js";
import { between, partLines } from "./source.js";

const example = (path: string) => readFileSync(new URL(`../../examples/shadcn/${path}`, import.meta.url), "utf8");
const app = example("src/mcp/orders.app.tsx");

it("finds one line, or a block up to its closing line", () => {
  const source = "a({\n  one: 1,\n  two: {\n    x: 1,\n  },\n});";
  expect(partLines(source, "  one:")).toEqual([1, 1]);
  expect(partLines(source, "  two: {")).toEqual([2, 4]);
  expect(partLines(source, "  three:")).toBeUndefined();
  expect(between("a\nb\nc\nd", "b", "c")).toBe("b\nc");
});

it("explains parts that are really in the example's config", () => {
  for (const part of CONFIG_PARTS) expect(partLines(app, part.start), part.start).toBeDefined();
});

it("shows the example's server", () => {
  expect(between(example("server.ts"), ...BUILD_SERVER)).toContain("registerApps(server");
});

it("tests requests against the example's own routes, with the outcome the page explains", () => {
  for (const { route } of ROUTES) expect(app).toContain(`route: "${route}"`);
  const routes = compileRoutes("orders", ROUTES);
  for (const request of REQUESTS) {
    expect(!!matchRoute(routes, { ...request, query: request.query ?? [] }), request.path).toBe(request.allowed);
  }
});
