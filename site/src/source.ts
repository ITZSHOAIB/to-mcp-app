// Finds the parts of the seat picker's setup the page shows, so the samples cannot drift from it.

/** The lines from the first one starting with `from` to the next one starting with `to`. */
export function between(source: string, from: string, to: string): string {
  const lines = source.split("\n");
  const first = lines.findIndex((line) => line.startsWith(from));
  const last = lines.findIndex((line, index) => index > first && line.startsWith(to));
  return first < 0 || last < 0 ? "" : lines.slice(first, last + 1).join("\n");
}

const TOKEN =
  /(?<comment>\/\/.*$)|(?<string>"[^"]*"|`[^`]*`)|(?<word>\b(?:import|from|export|default|const|return|function|new|async|await|type|true|false)\b)/g;

/** A line of code cut into its comments, strings, keywords and the rest. */
export function tokens(line: string): { text: string; kind?: string }[] {
  const out: { text: string; kind?: string }[] = [];
  let at = 0;
  for (const match of line.matchAll(TOKEN)) {
    const kind = Object.entries(match.groups ?? {}).find(([, value]) => value)?.[0];
    out.push({ text: line.slice(at, match.index) }, { text: match[0], kind });
    at = match.index + match[0].length;
  }
  out.push({ text: line.slice(at) });
  return out;
}
