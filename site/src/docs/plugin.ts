// Writes one static HTML file per docs page, so each has its own address, title and preview.
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";
import { docPages } from "./pages.js";
import { BASE, head, href, ORIGIN, render } from "./render.js";

const TITLE = "to-mcp-app: turn your React components into MCP Apps";
const DESCRIPTION =
  "Turn a React component you already have into an MCP App that works inside Claude and ChatGPT. Open source, MIT.";

/** Lets search engines show what this is: a free library, its code and its authors. */
const about = {
  "@context": "https://schema.org",
  "@type": "SoftwareSourceCode",
  name: "to-mcp-app",
  description: DESCRIPTION,
  url: `${ORIGIN}${BASE}`,
  codeRepository: "https://github.com/pairbuilt/to-mcp-app",
  programmingLanguage: "TypeScript",
  license: "https://opensource.org/licenses/MIT",
  author: [
    { "@type": "Person", name: "Sohab Sk", url: "https://sohab.dev" },
    { "@type": "Person", name: "Smith Gajjar", url: "https://www.smithgajjar.dev" },
  ],
};

const landingHead = `${head({ title: TITLE, description: DESCRIPTION, url: `${ORIGIN}${BASE}` })}
    <script type="application/ld+json">${JSON.stringify(about)}</script>`;

export function docs(): Plugin {
  const template = new URL("../../docs/index.html", import.meta.url);
  return {
    name: "site-docs",
    enforce: "post",
    // The landing page's title and sharing tags, from the same function as the docs'.
    transformIndexHtml(html, { filename }) {
      if (filename.includes("/docs/") || filename.endsWith("demo.html")) return html;
      return html.replace("<!--head-->", landingHead);
    },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const path = request.url?.split(/[?#]/)[0]?.replace(/(index\.html)?$/, "") ?? "";
        const pages = docPages();
        const page = pages.find((p) => href(p) === path || href(p) === `${path}/`);
        if (!page) return next();
        const html = await server.transformIndexHtml(path, render(readFileSync(template, "utf8"), page, pages));
        response.setHeader("content-type", "text/html; charset=utf-8");
        response.end(html);
      });
    },
    generateBundle(_, bundle) {
      const built = bundle["docs/index.html"];
      if (built?.type !== "asset") throw new Error("The docs template was not built");
      const shell = String(built.source);
      const pages = docPages();
      for (const page of pages) {
        const html = render(shell, page, pages);
        if (!page.slug) built.source = html;
        else this.emitFile({ type: "asset", fileName: `docs/${page.slug}/index.html`, source: html });
      }
      const urls = [`${ORIGIN}${BASE}`, ...pages.map((page) => `${ORIGIN}${href(page)}`)];
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `  <url><loc>${url}</loc></url>`).join("\n")}\n</urlset>\n`,
      });
    },
  };
}
