// The page's explanations. Each one is something to try, and says what happened in plain words.
import { useEffect, useRef, useState } from "react";
import { BUILD_START, CONFIG_START, FAQ, GAPS, PERMISSIONS, SERVER_START, SETUP } from "../content.js";
import appSource from "../seats/seats.app.tsx?raw";
import serverSource from "../seats/server.ts?raw";
import viteSource from "../seats/vite.mcp.config.ts?raw";
import { between } from "../source.js";
import { Composer, ToolRow } from "./chat.js";
import { Code } from "./code.js";
import { type Permission, reaches } from "./rules.js";
import { SeatCard } from "./seat-card.js";
import { isCalm, useSeen } from "./use-seen.js";

const TALK = [
  ["you", "Get me two seats for Friday"],
  ["chat", "37 seats are free: A4, B3, B6, C2, C6, C7, D1, D2, D5, D6, D10, E2, E3, E8 and 23 more."],
  ["you", "Which are together, near the middle?"],
  ["chat", "D5 and D6, €72 each."],
  ["you", "What's the view like?"],
  ["chat", "Row D is the fourth row, close to the centre. Shall I book them?"],
] as const;

/** The same two seats, by typing and by clicking. */
export function WhatDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useSeen(ref, 0.5);
  const [said, setSaid] = useState(() => (isCalm() ? TALK.length : 1));
  const [booked, setBooked] = useState(false);
  useEffect(() => {
    if (!seen.ever || said >= TALK.length) return;
    const timer = setTimeout(() => setSaid(said + 1), 1300);
    return () => clearTimeout(timer);
  }, [seen.ever, said]);
  return (
    <div className="versus" ref={ref}>
      <figure>
        <figcaption>A chat with only text</figcaption>
        <div className="talk">
          {TALK.map(([who, text], index) => (
            <p key={text} data-who={who} data-said={index < said || undefined}>
              {text}
            </p>
          ))}
          <Composer />
        </div>
      </figure>
      <figure data-app>
        <figcaption>The same chat with an MCP App</figcaption>
        <div className="talk">
          <p data-who="you" data-said>
            Get me two seats for Friday
          </p>
          <ToolRow />
          <SeatCard booked={booked} onBook={() => setBooked(true)} />
          <p className="hint" aria-live="polite">
            {booked ? (
              <>
                Done, and you saw what you picked.{" "}
                <button type="button" onClick={() => setBooked(false)}>
                  Undo it
                </button>
              </>
            ) : (
              "Go on, pick your seats and book."
            )}
          </p>
          <Composer />
        </div>
      </figure>
    </div>
  );
}

type Gap = (typeof GAPS)[number]["id"];
/** What is missing when a component lands in a chat. The switches come on one by one, then they are yours. */
export function WhyDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useSeen(ref, 0.5);
  const [on, setOn] = useState<Gap[]>(() => (isCalm() ? GAPS.map(({ id }) => id) : []));
  const [mine, setMine] = useState(isCalm);
  const [booked, setBooked] = useState(false);
  const [dead, setDead] = useState(0);
  useEffect(() => {
    const next = GAPS[on.length];
    if (!seen.ever || mine || !next) return;
    const timer = setTimeout(() => setOn([...on, next.id]), 1900);
    return () => clearTimeout(timer);
  }, [seen.ever, mine, on]);
  const has = (id: Gap) => on.includes(id);
  return (
    <div className="gaps" ref={ref}>
      <div className="gap-chat">
        <p data-who="you">Get me two seats for Friday</p>
        <ToolRow />
        <div key={dead} className={dead ? "shake" : undefined}>
          <SeatCard
            empty={!has("data")}
            plain={!has("look")}
            booked={booked && has("data") && has("buttons")}
            onBook={() => (has("data") && has("buttons") ? setBooked(true) : setDead(dead + 1))}
          />
        </div>
        <p className="hint" aria-live="polite">
          {on.length === GAPS.length
            ? "Now it works like it does in your app."
            : `Still missing: ${GAPS.filter(({ id }) => !has(id))
                .map(({ name }) => name.toLowerCase())
                .join(", ")}.`}
        </p>
        <Composer />
      </div>
      <fieldset className="switches">
        <legend>What to-mcp-app brings along</legend>
        {GAPS.map((gap) => (
          <label key={gap.id}>
            <input
              type="checkbox"
              checked={has(gap.id)}
              onChange={() => {
                setMine(true);
                setBooked(false);
                setOn(has(gap.id) ? on.filter((id) => id !== gap.id) : [...on, gap.id]);
              }}
            />
            <span>
              <b>{gap.name}</b>
              <span>{has(gap.id) ? gap.with : gap.without}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </div>
  );
}

const SOURCES = {
  describe: between(appSource, CONFIG_START, "}"),
  build: between(viteSource, BUILD_START, "}"),
  serve: between(serverSource, SERVER_START, "}"),
};
export function SetupDemo() {
  const [step, setStep] = useState<(typeof SETUP)[number]>(SETUP[0]);
  return (
    <div className="setup">
      <fieldset className="setup-steps">
        <legend className="sr-only">Step</legend>
        {SETUP.map((option, index) => (
          <label key={option.id}>
            <input
              type="radio"
              name="setup"
              className="sr-only"
              checked={option === step}
              onChange={() => setStep(option)}
            />
            <span>
              <i aria-hidden="true">{index + 1}</i>
              <b>{option.name}</b>
              <span>{option.plain}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="file">
        <p className="file-name">{step.file}</p>
        <div key={step.id} className="fresh">
          <Code source={SOURCES[step.id]} label={step.file} />
        </div>
      </div>
    </div>
  );
}

export function RulesDemo() {
  const [on, setOn] = useState(["see", "book"]);
  const [tried, setTried] = useState<{ permission: Permission; ok: boolean; key: number }>();
  const attempt = (permission: Permission, list = on) =>
    setTried({
      permission,
      ok: reaches(
        PERMISSIONS.filter(({ id }) => list.includes(id)),
        permission,
      ),
      key: (tried?.key ?? 0) + 1,
    });
  const shown = tried ?? { permission: PERMISSIONS[0], ok: true, key: 0 };
  return (
    <div className="rules">
      <ul className="switches">
        {PERMISSIONS.map((permission) => (
          <li key={permission.id}>
            <label>
              <input
                type="checkbox"
                checked={on.includes(permission.id)}
                onChange={() => {
                  const list = on.includes(permission.id)
                    ? on.filter((id) => id !== permission.id)
                    : [...on, permission.id];
                  setOn(list);
                  attempt(permission, list);
                }}
              />
              <span>
                <b>{permission.name}</b>
                <code>{permission.rule.route}</code>
              </span>
            </label>
            <button type="button" onClick={() => attempt(permission)}>
              Try it<span className="sr-only">: {permission.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="trip" data-ok={shown.ok} data-tried={!!tried || undefined}>
        <div className="trip-road" aria-hidden="true">
          <span>The chat</span>
          <span>Your server</span>
          <span>Your API</span>
          <i key={shown.key} />
        </div>
        <div aria-live="polite">
          <p key={`result-${shown.key}`} className="trip-result fresh">
            {shown.ok ? "It gets through" : "Stopped at your server"}
          </p>
          <p>{shown.ok ? `${shown.permission.name}: this is on your list.` : shown.permission.off}</p>
        </div>
      </div>
    </div>
  );
}

export function KnowsDemo() {
  const [asked, setAsked] = useState(false);
  return (
    <div className="knows">
      <div>
        <h3>On the user's screen</h3>
        <SeatCard booked>
          <button type="button" className="card-main" onClick={() => setAsked(!asked)}>
            {asked ? "Start again" : "Ask about my seats"}
          </button>
        </SeatCard>
      </div>
      <div aria-live="polite">
        <h3>What the AI has been told</h3>
        <ul>
          <li>A request for seats worked. So did a booking.</li>
          {asked && (
            <>
              <li className="fresh">Booked for fri: Row D, seats 5 and 6, 144 EUR.</li>
              <li className="fresh">Tell me about my seats.</li>
            </>
          )}
        </ul>
        <p className="hint">
          {asked ? "You chose to share this, by connecting the button." : "Not which seats, or what they cost."}
        </p>
      </div>
    </div>
  );
}

export function Questions() {
  return (
    <div className="faq">
      {FAQ.map(({ q, a }, index) => (
        <details key={q} name="faq" open={index === 0}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  );
}
