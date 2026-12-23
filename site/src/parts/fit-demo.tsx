// Tick what a component uses, and read the answer and the setup it needs.
import { useState } from "react";
import { paint } from "./code.js";
import { NEEDS, type Need, PRESETS, setupFor } from "./fit.js";

const ICONS: Record<string, string> = {
  hooks: "M15 3v11a5.5 5.5 0 0 1-11 0v-3l3.5 3.5M12 3h6",
  styles: "M4 20c4 0 5-2 5-4a3 3 0 1 0-6 0c0 2-1 3-1 3s1 1 2 1ZM9 14 19 3l2 2-10 11",
  images: "M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M15.5 9.5h.01",
  api: "M4 8h15l-4-4M20 16H5l4 4",
  query: "M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5",
  router: "M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0",
  graphql: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 3 4 16.5h16z",
  stream: "M2 12h4l3-8 5 16 3-8h5",
  storage: "M4 6c0-4 16-4 16 0v12c0 4-16 4-16 0zM4 6c0 4 16 4 16 0M4 12c0 4 16 4 16 0",
  server: "M3 4h18v7H3zM3 13h18v7H3zM7 7.5h.01M7 16.5h.01",
};
const COUNTS = ["no", "one", "two", "three", "four", "five", "six"];

function kindOf({ answer, wrap, route, direct }: Need) {
  if (answer === "no") return { kind: "no", label: "Can't run in a chat" };
  if (answer === "careful") return { kind: "careful", label: "Limited by the chat" };
  return wrap || route || direct ? { kind: "add", label: "Works, add a line" } : { kind: "works", label: "Just works" };
}

function answerOf({ answer, additions }: ReturnType<typeof setupFor>) {
  if (answer === "no") return "Not as it is.";
  if (additions === 0) return answer === "careful" ? "Yes, with care." : "Yes, as it is.";
  return `Yes, with ${COUNTS[additions]} ${additions === 1 ? "addition" : "additions"}.`;
}

export function FitDemo() {
  const [uses, setUses] = useState(PRESETS[0]?.uses ?? []);
  const [last, setLast] = useState("query");
  const result = setupFor(uses);
  const blocker = result.used.find(({ answer }) => answer === "no");
  const about = blocker ?? NEEDS.find(({ id }) => id === last);
  const seen = new Map<string, number>();
  return (
    <div className="fit">
      <div>
        {/* biome-ignore lint/a11y/useSemanticElements: buttons that fill in the choices below. */}
        <div className="fit-presets" role="group" aria-label="Start from an example">
          {PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              aria-pressed={preset.uses.length === uses.length && preset.uses.every((id) => uses.includes(id))}
              onClick={() => {
                setUses(preset.uses);
                setLast(preset.uses.at(-1) ?? last);
              }}
            >
              {preset.name}
            </button>
          ))}
        </div>
        <fieldset className="fit-tiles">
          <legend className="sr-only">What your component uses</legend>
          {NEEDS.map((need) => {
            const { kind, label } = kindOf(need);
            return (
              <label key={need.id} data-kind={kind}>
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={uses.includes(need.id)}
                  onChange={() => {
                    setLast(need.id);
                    setUses(uses.includes(need.id) ? uses.filter((id) => id !== need.id) : [...uses, need.id]);
                  }}
                />
                <span>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <title>{need.name}</title>
                    <path d={ICONS[need.id]} />
                  </svg>
                  <b>{need.name}</b>
                  <small>{label}</small>
                  <i aria-hidden="true" />
                </span>
              </label>
            );
          })}
        </fieldset>
      </div>
      <div className="fit-result" data-answer={result.answer}>
        <div aria-live="polite">
          <p key={answerOf(result)} className="fit-answer fresh">
            {answerOf(result)}
          </p>
          {about && (
            <p className="fit-note">
              <b>{about.name}.</b> {about.note}
            </p>
          )}
        </div>
        {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling pane must be reachable by keyboard. */}
        <section className="code" tabIndex={0} aria-label="The setup file">
          <code>
            {result.lines.map(({ text, added }) => {
              const nth = (seen.get(text) ?? 0) + 1;
              seen.set(text, nth);
              return (
                <span key={`${text}${nth}`} className="line" data-added={added || undefined}>
                  {paint(text)}
                  {"\n"}
                </span>
              );
            })}
          </code>
        </section>
      </div>
    </div>
  );
}
