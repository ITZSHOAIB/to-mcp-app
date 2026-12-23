import { describe, expect, it } from "vitest";
import { anchor, resolveLink, sections } from "./markdown.js";

const readme = ["# Title", "intro", "## One", "```sh", "## not a heading", "```", "### Deeper", "## Two", "two"].join(
  "\n",
);

describe("sections", () => {
  it("takes a section with its subsections, ignoring headings inside code", () => {
    expect(sections(readme, ["One"])).toBe("## One\n```sh\n## not a heading\n```\n### Deeper");
  });
  it("takes the text before the first section", () => {
    expect(sections(readme, [""])).toBe("intro");
  });
  it("fails loudly when a heading was renamed", () => {
    expect(() => sections(readme, ["Three"])).toThrow(/Three/);
  });
});

describe("anchor", () => {
  it("matches GitHub's heading ids", () => {
    expect(anchor("Limits and hooks")).toBe("limits-and-hooks");
    expect(anchor("`forward`")).toBe("forward");
    expect(anchor("Spike results (2026-12-12)")).toBe("spike-results-2026-12-12");
  });
});

describe("resolveLink", () => {
  const site = {
    base: "/b/docs/",
    repo: "https://github.com/o/r",
    files: { "docs/adr/0001-a.md": "adr-a" },
    anchors: { actions: "actions", graphql: "bridge" },
  };
  const go = (href: string, from = "README.md") => resolveLink(href, from, site);
  it("keeps outside links", () => {
    expect(go("https://example.com/x")).toBe("https://example.com/x");
  });
  it("sends a README anchor to the page that has it", () => {
    expect(go("#actions")).toBe("/b/docs/actions/#actions");
    expect(go("#graphql")).toBe("/b/docs/bridge/#graphql");
  });
  it("sends a documented file to its page, from any folder", () => {
    expect(go("docs/adr/0001-a.md")).toBe("/b/docs/adr-a/");
    expect(go("adr/0001-a.md#why", "docs/prd.md")).toBe("/b/docs/adr-a/#why");
  });
  it("sends anything else to GitHub", () => {
    expect(go("examples/shadcn/server.ts")).toBe("https://github.com/o/r/blob/main/examples/shadcn/server.ts");
    expect(go("../../test/a.test.ts", "docs/adr/0001-a.md")).toBe("https://github.com/o/r/blob/main/test/a.test.ts");
  });
});
