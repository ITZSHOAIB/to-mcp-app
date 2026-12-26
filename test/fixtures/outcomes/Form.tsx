// A component that awaits its callbacks, as it would in its own app, and says how each one went.
import { useState } from "react";

type Callback = (text: string) => Promise<void>;
type Props = { onSave: Callback; onTell: Callback; onSay: Callback };

export function Form({ onSave, onTell, onSay }: Props) {
  const [outcome, setOutcome] = useState("idle");
  const run = async (action: Promise<void>) => {
    try {
      await action;
      setOutcome("ok");
    } catch (error) {
      const { reason, message } = error as Error & { reason?: string };
      setOutcome(`${reason}: ${message}`);
    }
  };
  return (
    <section>
      <h1>Form</h1>
      <output>{outcome}</output>
      {["good", "bad", "broken", "unsendable"].map((text) => (
        <button key={text} type="button" onClick={() => void run(onSave(text))}>
          Save {text}
        </button>
      ))}
      <button type="button" onClick={() => void run(onTell("hi"))}>
        Tell
      </button>
      <button type="button" onClick={() => void run(onSay("hi"))}>
        Say
      </button>
    </section>
  );
}
