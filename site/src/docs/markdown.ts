// The parts of turning the repo's Markdown into docs pages that are worth testing on their own.

/** GitHub's heading id: lower case, punctuation dropped, spaces to hyphens. */
export const anchor = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s/g, "-");

/** The named `##` sections, each with its subsections. `""` is the text before the first one. */
export function sections(markdown: string, names: string[]): string {
  const parts = new Map<string, string[]>([["", []]]);
  let current = "";
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (line.startsWith("```")) fenced = !fenced;
    if (!fenced && line.startsWith("## ")) {
      current = line.slice(3).trim();
      parts.set(current, []);
    }
    if (fenced || !line.startsWith("# ")) parts.get(current)?.push(line);
  }
  return names
    .map((name) => {
      const lines = parts.get(name);
      if (!lines) throw new Error(`No "## ${name}" section for the docs`);
      return lines.join("\n").trim();
    })
    .join("\n\n");
}

export interface Links {
  base: string;
  repo: string;
  /** Repo path to page slug. */
  files: Record<string, string>;
  /** README heading id to page slug. */
  anchors: Record<string, string>;
}

/** Where a link written for GitHub goes on the docs site. */
export function resolveLink(href: string, from: string, { base, repo, files, anchors }: Links): string {
  if (/^[a-z]+:/i.test(href)) return href;
  const page = (slug: string, hash: string) => `${base}${slug && `${slug}/`}${hash && `#${hash}`}`;
  const url = new URL(href, `file:///${from}`);
  const path = url.pathname.slice(1).replace(/\/$/, "");
  const hash = url.hash.slice(1);
  if (href.startsWith("#")) {
    const slug = from === "README.md" ? anchors[hash] : files[from];
    return slug === undefined ? href : page(slug, hash);
  }
  const slug = files[path];
  if (slug !== undefined) return page(slug, hash);
  return `${repo}/${/\.\w+$|LICENSE$/.test(path) ? "blob" : "tree"}/main/${path}${url.hash}`;
}
