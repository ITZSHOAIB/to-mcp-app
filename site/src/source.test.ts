import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { BUILD_START, CONFIG_START, PERMISSIONS, SERVER_START } from "./content.js";
import { between } from "./source.js";

const example = (path: string) => readFileSync(new URL(`./seats/${path}`, import.meta.url), "utf8");
const app = example("seats.app.tsx");

it("takes the lines from one start to the next end", () => {
  expect(between("a\nb\nc\nd", "b", "c")).toBe("b\nc");
  expect(between("a\nb", "x", "b")).toBe("");
});

it("shows the seat picker's own files", () => {
  expect(between(app, CONFIG_START, "}")).toContain('name: "seats"');
  expect(between(example("vite.mcp.config.ts"), BUILD_START, "}")).toContain("mcpApps(");
  expect(between(example("server.ts"), SERVER_START, "}")).toContain("registerApps(server");
});

it("starts with the permissions the seat picker really has", () => {
  for (const { id, rule } of PERMISSIONS) {
    expect(app.includes(`route: "${rule.route}"`), id).toBe(id === "see" || id === "book");
  }
});
