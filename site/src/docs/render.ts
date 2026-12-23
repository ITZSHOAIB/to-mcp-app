// Turns one docs page into its HTML. Runs while the site builds, never in the browser.
import { Marked } from "marked";
import { LOGOS } from "../logos.js";
import { tokens } from "../source.js";
import { anchor, type Links, resolveLink } from "./markdown.js";
import { type DocPage, TABS } from "./pages.js";

export const BASE = "/to-mcp-app/";
export const ORIGIN = "https://pairbuilt.github.io";
const REPO = "https://github.com/pairbuilt/to-mcp-app";
const NPM = "https://www.npmjs.com/package/to-mcp-app";

export const esc = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

export const href = (page: DocPage) => `${BASE}docs/${page.slug && `${page.slug}/`}`;

export function links(pages: DocPage[]): Links {
  const anchors: Record<string, string> = {};
  const files: Record<string, string> = { "docs/adr": "decisions", "README.md": "" };
  for (const page of pages) {
    if (page.file !== "README.md") files[page.file] = page.slug;
    else for (const [, title] of page.markdown.matchAll(/^#{2,4} (.+)$/gm)) anchors[anchor(title ?? "")] = page.slug;
  }
  // A page that dropped its only heading still answers to it.
  for (const page of pages) if (page.file === "README.md" && page.slug) anchors[anchor(page.title)] ??= page.slug;
  return { base: `${BASE}docs/`, repo: REPO, files, anchors };
}

function article(page: DocPage, site: Links) {
  const toc: { id: string; text: string; depth: number }[] = [];
  const marked = new Marked({
    renderer: {
      heading({ tokens: inner, depth }) {
        const html = this.parser.parseInline(inner);
        const text = html.replace(/<[^>]+>/g, "").replace(/&#39;/g, "'");
        const id = anchor(text);
        if (depth < 4) toc.push({ id, text, depth });
        return `<h${depth} id="${id}"><a href="#${id}">${html}</a></h${depth}>`;
      },
      link({ href: to, tokens: inner }) {
        return `<a href="${esc(resolveLink(to, page.file, site))}">${this.parser.parseInline(inner)}</a>`;
      },
      code({ text, lang }) {
        const lines = text
          .split("\n")
          .map((line) =>
            tokens(line)
              .map(({ text: part, kind }) => (kind ? `<span class="t-${kind}">${esc(part)}</span>` : esc(part)))
              .join(""),
          )
          .map((line) => `<span class="line">${line}\n</span>`)
          .join("");
        const label = esc(lang ? `${lang} example` : "Example");
        return `<div class="snippet"><button type="button" class="snippet-copy">Copy</button><section class="code" tabindex="0" aria-label="${label}"><code>${lines}</code></section></div>`;
      },
      table(token) {
        const cell = (c: (typeof token.header)[number], tag: string) =>
          `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`;
        const head = token.header.map((c) => cell(c, "th")).join("");
        const rows = token.rows.map((row) => `<tr>${row.map((c) => cell(c, "td")).join("")}</tr>`).join("");
        return `<div class="table" tabindex="0"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
      },
    },
  });
  return { html: marked.parse(page.markdown, { async: false }), toc };
}

/** A plain first sentence or two, for search results and link previews. */
export function summary(markdown: string) {
  const text = markdown
    .replace(/```[\s\S]*?```/g, "")
    .split(/\n\s*\n/)
    .find((block) => /^[A-Za-z`*[]/.test(block.trim()) && block.length > 40);
  const plain = (text ?? "Documentation for to-mcp-app.")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[`*]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > 155 ? `${plain.slice(0, plain.lastIndexOf(" ", 154))}…` : plain;
}

export function head({ title, description, url }: { title: string; description: string; url: string }) {
  const image = `${ORIGIN}${BASE}og.jpg`;
  const meta = (key: string, value: string, attribute = "property") =>
    `<meta ${attribute}="${key}" content="${esc(value)}" />`;
  return [
    `<title>${esc(title)}</title>`,
    meta("description", description, "name"),
    `<link rel="canonical" href="${url}" />`,
    meta("og:type", "website"),
    meta("og:site_name", "to-mcp-app"),
    meta("og:title", title),
    meta("og:description", description),
    meta("og:url", url),
    meta("og:image", image),
    meta("og:image:width", "1200"),
    meta("og:image:height", "630"),
    meta("og:image:alt", "to-mcp-app: turn your component into an MCP App"),
    meta("twitter:card", "summary_large_image", "name"),
    meta("twitter:image", image, "name"),
  ].join("\n    ");
}

const logo = (to: string, name: keyof typeof LOGOS, label: string) =>
  `<a class="logo" href="${to}"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="${LOGOS[name]}" fill="currentColor"/></svg><span class="sr-only">${label}</span></a>`;

export function render(template: string, page: DocPage, pages: DocPage[]) {
  const site = links(pages);
  const { html, toc } = article(page, site);
  const groups = [...new Set(pages.filter((p) => p.tab === page.tab).map((p) => p.group))];
  const tabs = TABS.map((tab) => {
    const first = pages.find((p) => p.tab === tab);
    return first ? `<a href="${href(first)}"${tab === page.tab ? ' aria-current="true"' : ""}>${tab}</a>` : "";
  }).join("");
  const nav = groups
    .map((group) => {
      const items = pages
        .filter((p) => p.group === group)
        .map(
          (p) =>
            `<li><a href="${href(p)}"${p.slug === page.slug ? ' aria-current="page"' : ""}>${esc(p.title)}</a></li>`,
        )
        .join("");
      // The decisions are many and seldom read, so they stay folded until one is open.
      return group === "Decisions"
        ? `<details${page.group === group ? " open" : ""}><summary>${group}</summary><ul>${items}</ul></details>`
        : `<div><h2>${group}</h2><ul>${items}</ul></div>`;
    })
    .join("");
  const at = pages.indexOf(page);
  const step = (p: DocPage | undefined, rel: string, label: string) =>
    p ? `<a rel="${rel}" href="${href(p)}"><small>${label}</small>${esc(p.title)}</a>` : "";
  const onThisPage =
    toc.length > 1
      ? `<nav class="toc" aria-label="On this page"><h2>On this page</h2><ul>${toc
          .map((h) => `<li data-depth="${h.depth}"><a href="#${h.id}">${esc(h.text)}</a></li>`)
          .join("")}</ul></nav>`
      : "";
  const source = page.file === "docs/decisions.md" ? "docs/adr" : page.file;

  const body = `<header class="docs-nav">
      <a class="brand" href="${BASE}">to-mcp-app</a>
      <nav aria-label="Main">
        <a href="${BASE}">Home</a>
        <a href="${BASE}docs/" class="docs-home">Docs</a>
        ${logo(REPO, "github", "GitHub")}
        ${logo(NPM, "npm", "npm")}
        <button type="button" class="theme" aria-pressed="false">
          <span class="switch" aria-hidden="true"></span>
          <span class="sr-only">Dark theme</span>
        </button>
      </nav>
    </header>
    <nav class="tabs" aria-label="Sections">${tabs}</nav>
    <div class="docs">
      <details class="side" open><summary>All pages</summary><nav aria-label="Docs">${nav}</nav></details>
      <main>
        <header class="docs-title" data-tab="${anchor(page.tab)}">
          <span class="sticker" aria-hidden="true"></span>
          <p>${esc(page.group)}</p>
          <h1 id="${anchor(page.title)}">${esc(page.title)}</h1>
        </header>
        <article>${html}</article>
        <nav class="steps" aria-label="More pages">${step(pages[at - 1], "prev", "Previous")}${step(pages[at + 1], "next", "Next")}</nav>
        <p class="edit"><a href="${REPO}/blob/main/${source}">Edit this page on GitHub</a></p>
      </main>
      ${onThisPage}
    </div>`;

  return template
    .replace(
      "<!--head-->",
      head({
        title: page.slug ? `${page.title} · to-mcp-app docs` : "to-mcp-app docs",
        description: summary(page.markdown),
        url: `${ORIGIN}${href(page)}`,
      }),
    )
    .replace("<!--body-->", () => body);
}
