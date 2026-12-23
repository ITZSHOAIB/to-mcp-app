import { expect, it } from "vitest";
import { setupFor } from "./fit.js";

const text = (uses: string[]) =>
  setupFor(uses)
    .lines.map(({ text }) => text)
    .join("\n");
const added = (uses: string[]) => setupFor(uses).lines.filter((line) => line.added);

it("asks for nothing when everything works unchanged", () => {
  expect(setupFor(["hooks", "styles", "images"])).toMatchObject({ answer: "yes", additions: 0 });
  expect(added(["hooks", "styles"])).toEqual([]);
  expect(text(["hooks"])).not.toMatch(/wrapper|network/);
});

it("nests providers and lists routes", () => {
  const code = text(["query", "router", "api", "graphql"]);
  expect(code.indexOf("<QueryClientProvider")).toBeLessThan(code.indexOf("<MemoryRouter>"));
  expect(code.indexOf("</MemoryRouter>")).toBeLessThan(code.indexOf("</QueryClientProvider>"));
  expect(code).toContain('{ route: "GET /api/seats" }');
  expect(code).toContain('{ route: "POST /graphql", write: true }');
  expect(setupFor(["query", "router", "api", "graphql"]).additions).toBe(4);
});

it("closes every bracket it opens", () => {
  for (const uses of [[], ["query"], ["api"], ["stream"], ["query", "router", "user", "api", "graphql", "stream"]]) {
    const code = text(uses);
    for (const [open, close] of ["()", "{}", "[]"]) {
      expect(code.split(open as string).length, `${uses} ${open}`).toBe(code.split(close as string).length);
    }
  }
});

it("says no to Server Components, and warns about storage", () => {
  expect(setupFor(["hooks", "server"]).answer).toBe("no");
  expect(setupFor(["storage"])).toMatchObject({ answer: "careful", additions: 0 });
});
