// The page's small working demos. Each version arranges and styles them its own way.
import { useState } from "react";
import serverSource from "../../../examples/shadcn/server.ts?raw";
import appSource from "../../../examples/shadcn/src/mcp/orders.app.tsx?raw";
import viteSource from "../../../examples/shadcn/vite.mcp.config.ts?raw";
import { compileRoutes, matchRoute } from "../../../src/bridge/routes.server.js";
import { BUILD_SERVER, CAPABILITIES, CONFIG_PARTS, FAQ, REQUESTS, ROUTES, VERDICTS, VIEWPOINTS } from "../content.js";
import { between, partLines } from "../source.js";
import { Code } from "./code.js";

type ChoiceProps<T> = {
  legend: string;
  name: string;
  options: T[];
  value: T;
  onChange: (value: T) => void;
  label: (value: T) => React.ReactNode;
};
/** Radio buttons: arrow keys, focus and names come from the browser. */
function Choice<T>({ legend, name, options, value, onChange, label }: ChoiceProps<T>) {
  return (
    <fieldset className={`choice choice-${name}`}>
      <legend className="sr-only">{legend}</legend>
      {options.map((option, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: options are a fixed list.
        <label key={index}>
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={option === value}
            onChange={() => onChange(option)}
          />
          <span>{label(option)}</span>
        </label>
      ))}
    </fieldset>
  );
}

const first = <T,>(list: T[]) => list[0] as T;

export function ConfigDemo() {
  const [part, setPart] = useState(first(CONFIG_PARTS));
  return (
    <div className="config">
      <div className="config-pick">
        <Choice
          legend="Part of the config"
          name="part"
          options={CONFIG_PARTS}
          value={part}
          onChange={setPart}
          label={(p) => p.label}
        />
        <dl className="pair" aria-live="polite">
          <div key={part.id} className="fresh">
            <dt>In your app</dt>
            <dd>{part.before}</dd>
          </div>
          <div>
            <dt>In the chat</dt>
            <dd>{part.after}</dd>
          </div>
        </dl>
      </div>
      <div className="file">
        <p className="file-name">src/mcp/orders.app.tsx</p>
        <Code source={appSource} label="orders.app.tsx" lit={partLines(appSource, part.start)} />
      </div>
    </div>
  );
}

const STEPS = [
  {
    label: "Build",
    file: "vite.mcp.config.ts",
    source: viteSource,
    note: "Each app becomes one HTML file. A manifest tells the server about all of them.",
  },
  {
    label: "Serve",
    file: "server.ts",
    source: between(serverSource, ...BUILD_SERVER),
    note: "Your MCP server reads the manifest. It never imports React or your components.",
  },
];
export function BuildDemo() {
  const [step, setStep] = useState(first(STEPS));
  return (
    <div className="build">
      <Choice legend="Step" name="step" options={STEPS} value={step} onChange={setStep} label={(s) => s.label} />
      <p className="build-note" aria-live="polite">
        {step.note}
      </p>
      <div className="file">
        <p className="file-name">{step.file}</p>
        <Code source={step.source} label={step.file} />
      </div>
    </div>
  );
}

const compiled = compileRoutes("orders", ROUTES);
const queryText = (query?: [string, string][]) => (query ? `?${query.map((pair) => pair.join("=")).join("&")}` : "");
export function BridgeDemo() {
  const [request, setRequest] = useState(first(REQUESTS));
  // The library's own matcher decides, not a copy of its rules.
  const match = matchRoute(compiled, { ...request, query: request.query ?? [] });
  return (
    <div className="bridge" data-allowed={!!match}>
      <Choice
        legend="Request the component sends"
        name="request"
        options={REQUESTS}
        value={request}
        onChange={setRequest}
        label={(r) => (
          <>
            <b>{r.method}</b> {r.path}
            {queryText(r.query)}
          </>
        )}
      />
      <div key={request.method + request.path} className="track" aria-hidden="true">
        <span>Component</span>
        <span>Your server</span>
        <span>Your API</span>
        <i />
      </div>
      <div className="gate" aria-live="polite">
        <p key={request.path + request.method} className="gate-result">
          {match ? "Allowed" : "Refused"}
        </p>
        <p>{request.why}</p>
        <ul className="routes">
          {ROUTES.map(({ route, write }) => (
            <li key={route} data-hit={match?.route.id === route || undefined}>
              <code>{route}</code>
              {write && <span>write</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function ActionDemo() {
  const [sent, setSent] = useState(false);
  return (
    <div className="action" data-sent={sent || undefined}>
      <div className="action-card">
        <p>
          <b>Keyboard</b>
          <span>Order A-100</span>
        </p>
        <button type="button" onClick={() => setSent(!sent)}>
          {sent ? "Undo" : "Ask about this order"}
        </button>
      </div>
      <ol aria-live="polite">
        <li>
          <span>First, the model learns what is on screen</span>
          <p key={String(sent)} className="fresh">
            {sent ? "The orders view shows order A-100: Keyboard, 42 EUR, paid." : "Nothing sent yet"}
          </p>
        </li>
        <li>
          <span>Then your user's message is posted</span>
          <p key={String(sent)} className="fresh">
            {sent ? "Tell me about order A-100." : "Nothing sent yet"}
          </p>
        </li>
      </ol>
    </div>
  );
}

export function CompatDemo() {
  const [picked, setPicked] = useState(first(CAPABILITIES));
  return (
    <div className="compat">
      <Choice
        legend="What your component uses"
        name="uses"
        options={CAPABILITIES}
        value={picked}
        onChange={setPicked}
        label={(c) => c.name}
      />
      <div className="verdict" data-verdict={picked.verdict} aria-live="polite">
        <p key={picked.name} className="verdict-name fresh">
          {picked.name}
        </p>
        <p key={VERDICTS[picked.verdict]} className="verdict-result fresh">
          {VERDICTS[picked.verdict]}
        </p>
        <p>{picked.note}</p>
      </div>
    </div>
  );
}

export function SecurityDemo() {
  const [view, setView] = useState(first(VIEWPOINTS));
  return (
    <div className="views">
      <Choice
        legend="Who is looking"
        name="view"
        options={VIEWPOINTS}
        value={view}
        onChange={setView}
        label={(v) => v.label}
      />
      <div className="view" aria-live="polite">
        <p className="view-label">Sees</p>
        <p key={view.id} className="view-sees fresh">
          {view.sees}
        </p>
        <p className="view-label">Never gets</p>
        <ul>
          {view.never.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function Questions() {
  return (
    <div className="faq">
      {FAQ.map(({ q, a }) => (
        <details key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  );
}
