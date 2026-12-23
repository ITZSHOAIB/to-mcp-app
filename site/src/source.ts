// Finds the parts of the example's source the page shows, so the samples cannot drift from it.

/** The 0-based first and last line of the part that starts with `start`. A block ends at its own closing line. */
export function partLines(source: string, start: string): [number, number] | undefined {
  const lines = source.split("\n");
  const first = lines.findIndex((line) => line.startsWith(start));
  if (first < 0) return undefined;
  if (!/[{[(]$/.test(lines[first] ?? "")) return [first, first];
  const indent = /^\s*/.exec(start)?.[0] ?? "";
  const last = lines.findIndex(
    (line, index) => index > first && line.startsWith(indent) && /^[}\])]/.test(line.slice(indent.length)),
  );
  return [first, last < 0 ? first : last];
}

/** The lines from the first one starting with `from` to the next one starting with `to`. */
export function between(source: string, from: string, to: string): string {
  const lines = source.split("\n");
  const first = lines.findIndex((line) => line.startsWith(from));
  const last = lines.findIndex((line, index) => index > first && line.startsWith(to));
  return first < 0 || last < 0 ? "" : lines.slice(first, last + 1).join("\n");
}
