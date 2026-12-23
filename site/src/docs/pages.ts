// Which Markdown becomes which docs page. The text lives in the repo's own files, so it cannot drift from them.
import { readdirSync, readFileSync } from "node:fs";
import { sections } from "./markdown.js";

export interface DocPage {
  tab: string;
  slug: string;
  group: string;
  title: string;
  file: string;
  markdown: string;
}

const root = new URL("../../../", import.meta.url);
const read = (file: string) => readFileSync(new URL(file, root), "utf8");

/** The tabs across the top, each with its own menu. */
export const TABS = ["Get started", "Usage", "Capabilities", "Security", "Reference"];

/** Pages cut from the README: tab, group, slug, title, then the `##` sections they take. */
const README: [string, string, string, string, string[]][] = [
  ["Get started", "Start here", "", "Introduction", ["", "Why"]],
  ["Get started", "Start here", "installation", "Installation", ["Install"]],
  ["Get started", "Start here", "quick-start", "Quick start", ["Quick start"]],
  ["Get started", "Start here", "example", "Example app", ["Example"]],
  ["Usage", "Concepts", "how-it-works", "How it fits together", ["How it fits together"]],
  ["Usage", "Guides", "app-config", "App config", ["App config"]],
  ["Usage", "Guides", "actions", "Actions", ["Actions"]],
  ["Usage", "Guides", "network-bridge", "Network bridge", ["Network bridge"]],
  ["Usage", "Guides", "direct-fetch", "Direct fetch", ["Direct fetch"]],
  ["Capabilities", "Capabilities", "what-works", "What works", ["What works"]],
  ["Capabilities", "Capabilities", "hosts", "Supported hosts", ["Hosts"]],
  ["Security", "Security", "security", "Security model", ["Security"]],
];

const FILES: [string, string, string, string, string][] = [
  ["Capabilities", "Capabilities", "release-checklist", "Release checklist", "docs/release-checklist.md"],
  ["Security", "Security", "security-research", "Security research", "docs/research/bridge-auth-security.md"],
  ["Reference", "Reference", "glossary", "Glossary", "GLOSSARY.md"],
  ["Reference", "Reference", "changelog", "Changelog", "CHANGELOG.md"],
  ["Reference", "Project", "requirements", "Product requirements", "docs/prd.md"],
  ["Reference", "Project", "releasing", "Releasing", "docs/releasing.md"],
  ["Reference", "Project", "external-app", "Testing on an outside app", "docs/research/external-app.md"],
  ["Reference", "Project", "decisions", "Decisions", "docs/adr"],
];

const heading = (markdown: string) => /^# (.+)$/m.exec(markdown)?.[1] ?? "";
/** The page's own title heading is written by the layout, so the text's is dropped. */
const body = (markdown: string) => markdown.replace(/^# .+$/m, "").trim();

export function docPages(): DocPage[] {
  const readme = read("README.md");
  const fromReadme = README.map(([tab, group, slug, title, names]) => {
    let markdown = sections(readme, names);
    // A page that is one section says its name once.
    if (names.length === 1) markdown = markdown.replace(/^## .+$/m, "").trim();
    // On its own page, the config is no longer "above".
    markdown = markdown.replace("the app config (above)", "[the app config](#app-config)");
    return { tab, group, slug, title, file: "README.md", markdown };
  });
  const decisions = readdirSync(new URL("docs/adr/", root))
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => {
      const markdown = read(`docs/adr/${name}`);
      return {
        tab: "Reference",
        group: "Decisions",
        slug: `decisions/${name.slice(0, -3)}`,
        title: heading(markdown),
        file: `docs/adr/${name}`,
        markdown: body(markdown),
      };
    });
  const index = decisions.map((page) => `- [${page.title}](${page.file.slice("docs/".length)})`).join("\n");
  const fromFiles = FILES.map(([tab, group, slug, title, file]) => ({
    tab,
    group,
    slug,
    title,
    file: file === "docs/adr" ? "docs/decisions.md" : file,
    markdown: file === "docs/adr" ? `What was decided, and why.\n\n${index}` : body(read(file)),
  }));
  return [...fromReadme, ...fromFiles, ...decisions];
}
