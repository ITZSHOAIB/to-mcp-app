// Host checks the fake host can't answer (#20): each shows its own result, so a run is read off the screen.
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";

const DIRECT = "https://api.github.com/zen";
const COPIED = "to-mcp-app clipboard check";

export function Checks() {
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: 12, display: "grid", gap: 8 }}>
      <FormCheck />
      <DialogCheck />
      <ClipboardCheck />
      <DirectCheck />
      <AbortCheck />
    </main>
  );
}

function Check({ name, result, children }: { name: string; result: string; children: ReactNode }) {
  return (
    <section style={{ border: "1px solid #8884", borderRadius: 6, padding: 8 }}>
      <strong>{name}</strong>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
        {children}
        <output>{result}</output>
      </div>
    </section>
  );
}

function FormCheck() {
  const [result, setResult] = useState("not run");
  return (
    <Check name="1. Form submit" result={result}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setResult(`pass: submitted "${new FormData(event.currentTarget).get("title")}"`);
        }}
      >
        <input name="title" defaultValue="hello" aria-label="Title" />
        <button type="submit">Submit</button>
      </form>
    </Check>
  );
}

const overlay: CSSProperties = {
  position: "fixed",
  inset: 0,
  background: "#0008",
  display: "grid",
  placeItems: "center",
};
const panel: CSSProperties = {
  background: "Canvas",
  color: "CanvasText",
  borderRadius: 8,
  padding: 16,
  width: 320,
  height: 360,
  display: "flex",
  flexDirection: "column",
  justifyContent: "space-between",
};

function DialogCheck() {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState("not run");
  return (
    <Check name="2. Modal dialog (taller than the closed View)" result={result}>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      {open && (
        <div style={overlay}>
          <div role="dialog" aria-modal="true" aria-label="Check dialog" style={panel}>
            <p>The button below sits 360px down. Can you see and press it?</p>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setResult("pass: bottom button reached");
              }}
            >
              Confirm
            </button>
          </div>
        </div>
      )}
    </Check>
  );
}

function ClipboardCheck() {
  const [result, setResult] = useState("not run");
  return (
    <Check name="3. Clipboard" result={result}>
      <button
        type="button"
        onClick={() =>
          navigator.clipboard.writeText(COPIED).then(
            () => setResult(`copied: paste into the chat, it should read "${COPIED}"`),
            (error: Error) => setResult(`fail: ${error.name}: ${error.message}`),
          )
        }
      >
        Copy
      </button>
    </Check>
  );
}

function DirectCheck() {
  const [result, setResult] = useState("not run");
  return (
    <Check name="4. Direct fetch (network.direct)" result={result}>
      <button
        type="button"
        onClick={() =>
          fetch(DIRECT).then(
            async (response) =>
              setResult(`${response.ok ? "pass" : "fail"}: ${response.status} ${await response.text()}`),
            (error: Error) => setResult(`fail: ${error.message}`),
          )
        }
      >
        Fetch {new URL(DIRECT).host}
      </button>
    </Check>
  );
}

function SlowRequest() {
  // Aborted on unmount: the server records whether the cancellation reached it.
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/slow", { signal: controller.signal }).catch(() => {});
    return () => controller.abort();
  }, []);
  return <span>request running…</span>;
}

function AbortCheck() {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState("not run");
  return (
    <Check name="5. Abort on unmount" result={result}>
      {running ? (
        <>
          <SlowRequest />
          <button type="button" onClick={() => setRunning(false)}>
            Unmount
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setRunning(true)}>
          Start slow request
        </button>
      )}
      <button
        type="button"
        onClick={() =>
          fetch("/api/slow/last").then(
            async (response) => setResult(`server saw: ${((await response.json()) as { outcome: string }).outcome}`),
            (error: Error) => setResult(`fail: ${error.message}`),
          )
        }
      >
        Ask server
      </button>
    </Check>
  );
}
