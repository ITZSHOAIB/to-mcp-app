import { type ReactNode, useEffect, useRef, useState } from "react";
import { INSTALL } from "../content.js";

const TOKEN =
  /(?<comment>\/\/.*$)|(?<string>"[^"]*"|`[^`]*`)|(?<word>\b(?:import|from|export|default|const|return|function|new|async|await|type|true|false)\b)/g;

function paint(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const match of line.matchAll(TOKEN)) {
    const kind = Object.entries(match.groups ?? {}).find(([, value]) => value)?.[0];
    out.push(
      line.slice(at, match.index),
      <span key={match.index} className={`t-${kind}`}>
        {match[0]}
      </span>,
    );
    at = match.index + match[0].length;
  }
  out.push(line.slice(at));
  return out;
}

export function Code({ source, label, lit }: { source: string; label: string; lit?: [number, number] }) {
  const pane = useRef<HTMLElement>(null);
  const first = lit?.[0];
  useEffect(() => {
    const line = first === undefined ? null : pane.current?.querySelector<HTMLElement>(`[data-line="${first}"]`);
    // Scrolls the pane only, never the page.
    if (line && pane.current) {
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      pane.current.scrollTo({
        top: line.offsetTop - pane.current.clientHeight / 3,
        behavior: calm ? "instant" : "smooth",
      });
    }
  }, [first]);
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling pane must be reachable by keyboard.
    <section ref={pane} className="code" tabIndex={0} aria-label={label}>
      <code>
        {source
          .trimEnd()
          .split("\n")
          .map((line, index) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: lines are fixed text.
              key={index}
              data-line={index}
              className="line"
              data-lit={(lit && index >= lit[0] && index <= lit[1]) || undefined}
            >
              {paint(line)}
              {"\n"}
            </span>
          ))}
      </code>
    </section>
  );
}

export function Install({ command = INSTALL }: { command?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);
  const copy = () =>
    navigator.clipboard.writeText(command).then(
      () => setState("copied"),
      () => setState("failed"),
    );
  return (
    <div className="install">
      <code>{command}</code>
      <button type="button" onClick={copy} data-state={state}>
        <span className="copy-icon" aria-hidden="true">
          <svg
            width="17"
            height="17"
            viewBox="0 0 17 17"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          >
            <title>Copy</title>
            <rect x="6" y="6" width="9" height="9" rx="2.4" />
            <path d="M11 3.4A1.9 1.9 0 0 0 9.2 2H4a2 2 0 0 0-2 2v5.2A1.9 1.9 0 0 0 3.4 11" strokeLinecap="round" />
          </svg>
          <svg
            width="17"
            height="17"
            viewBox="0 0 17 17"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            <title>Done</title>
            <path d="m3 9.2 3.6 3.6L14 5" />
          </svg>
        </span>
        <span aria-live="polite">{{ idle: "Copy", copied: "Copied", failed: "Select it" }[state]}</span>
        <span className="sr-only"> install command</span>
      </button>
    </div>
  );
}
