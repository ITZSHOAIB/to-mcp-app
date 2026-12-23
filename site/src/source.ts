// Finds the parts of the seat picker's setup the page shows, so the samples cannot drift from it.

/** The lines from the first one starting with `from` to the next one starting with `to`. */
export function between(source: string, from: string, to: string): string {
  const lines = source.split("\n");
  const first = lines.findIndex((line) => line.startsWith(from));
  const last = lines.findIndex((line, index) => index > first && line.startsWith(to));
  return first < 0 || last < 0 ? "" : lines.slice(first, last + 1).join("\n");
}
