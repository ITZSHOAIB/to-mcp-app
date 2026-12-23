// The hero's demo plays a short tour by itself. One running copy of the seat picker sits still
// while the place around it changes. A visitor can take over at any moment.
import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FromDemo, ToDemo } from "../demo/messages.js";
import type { Booking } from "../seats/api.js";
import { describe } from "../seats/seat-picker.js";
import { Composer, Icon, Reactions, ToolRow } from "./chat.js";
import { nextStep, type Place, placeOf, STEPS, type Start, startFor } from "./tour.js";
import { isCalm, useSeen } from "./use-seen.js";

const QUESTION = "Get me two seats for Friday";
/** The seats the tour books. */
const BOOKED = "D5,D6";
const NIGHTS: Record<string, string> = { thu: "Thursday", fri: "Friday", sat: "Saturday" };

export function HeroDemo({ onPlace }: { onPlace: (place: Place) => void }) {
  const tour = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLDivElement>(null);
  const iframe = useRef<HTMLIFrameElement>(null);
  // Low, so the tour already plays when only its bar is in view.
  const seen = useSeen(tour, 0.08);
  const [step, setStep] = useState(0);
  // Counts visits to a step, so a repeated one plays again.
  const [visit, setVisit] = useState(0);
  const [playing, setPlaying] = useState(() => !isCalm());
  const [touched, setTouched] = useState(false);
  const [run, setRun] = useState<{ key: number; start: Start }>({ key: 0, start: "free" });
  const [ready, setReady] = useState(false);
  const [height, setHeight] = useState(438);
  const [typed, setTyped] = useState(0);
  const [opened, setOpened] = useState(false);
  const [asked, setAsked] = useState<Booking[]>([]);
  const place = placeOf(step);
  const showing = ready && (step !== 1 || opened);
  const sent = step === 2 || (step === 1 && typed > QUESTION.length);

  const go = useCallback(
    (to: number) => {
      const start = startFor(step, to, touched);
      if (start) {
        setReady(false);
        setRun((was) => ({ key: was.key + 1, start }));
      }
      setTyped(0);
      setOpened(false);
      setAsked([]);
      setTouched(false);
      setStep(to);
      setVisit((was) => was + 1);
    },
    [step, touched],
  );

  const post = useCallback((message: ToDemo) => {
    iframe.current?.contentWindow?.postMessage(message, window.location.origin);
  }, []);
  useEffect(() => onPlace(place), [onPlace, place]);
  useEffect(() => {
    if (ready) post({ type: "theme", dark: place === "chat" });
  }, [post, ready, place]);

  const inChat = useRef(false);
  inChat.current = place === "chat";
  useEffect(() => {
    const listen = ({ origin, source, data }: MessageEvent<FromDemo>) => {
      if (origin !== window.location.origin || source !== iframe.current?.contentWindow) return;
      if (data.type === "ready") setReady(true);
      if (data.type === "size") setHeight(data.height);
      if (data.type === "ask" && inChat.current) setAsked((all) => [...all.slice(-1), data.booking]);
      if (data.type === "touch") {
        setTouched(true);
        setPlaying(false);
      }
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, []);

  // What each step does once it starts.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `visit` replays a step that is chosen again.
  useEffect(() => {
    if (!ready) return;
    const calm = isCalm();
    if (step === 2) post({ type: "play", calm });
    if (step !== 1) return;
    if (calm) {
      setTyped(QUESTION.length + 1);
      setOpened(true);
      return;
    }
    let count = 0;
    let open: ReturnType<typeof setTimeout> | undefined;
    const typing = setInterval(() => {
      count++;
      // A short pause at the end, before the message is sent.
      if (count === QUESTION.length + 6) {
        clearInterval(typing);
        setTyped(count);
        open = setTimeout(() => setOpened(true), 700);
      } else setTyped(Math.min(count, QUESTION.length));
    }, 45);
    return () => {
      clearInterval(typing);
      clearTimeout(open);
    };
  }, [step, visit, ready, post]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new visit restarts the clock.
  useEffect(() => {
    if (!playing || !seen.now) return;
    const timer = setTimeout(() => go(nextStep(step)), STEPS[step]?.time);
    return () => clearTimeout(timer);
  }, [playing, seen.now, step, visit, go]);

  useLayoutEffect(() => {
    const slot = stage.current?.querySelector<HTMLElement>(`[data-slot="${place}"]`);
    if (!stage.current || !slot) return;
    const align = () => {
      const from = stage.current?.getBoundingClientRect();
      const to = slot.getBoundingClientRect();
      if (!from || !live.current) return;
      live.current.style.width = `${to.width}px`;
      live.current.style.translate = `${to.left - from.left}px ${to.top - from.top}px`;
    };
    align();
    const watch = new ResizeObserver(align);
    for (const element of [stage.current, slot]) watch.observe(element);
    return () => watch.disconnect();
  }, [place]);

  return (
    <div className="tour" ref={tour} data-playing={(playing && seen.now) || undefined}>
      <div className="tour-bar">
        <ol className="tour-steps">
          {STEPS.map(({ label, time }, index) => (
            <li key={label}>
              <button type="button" aria-current={index === step ? "step" : undefined} onClick={() => go(index)}>
                <span>{label}</span>
                <i aria-hidden="true">
                  {index === step && <b key={`${visit}-${playing}`} style={{ animationDuration: `${time}ms` }} />}
                </i>
              </button>
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="tour-toggle"
          onClick={() => {
            if (!playing) go(touched ? 0 : nextStep(step));
            setPlaying(!playing);
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <title>{playing ? "Pause" : "Play"}</title>
            {playing ? <path d="M3 2h3.5v12H3zM9.5 2H13v12H9.5z" /> : <path d="M4 1.5v13L14 8z" />}
          </svg>
          {playing ? "Pause" : "Play"}
        </button>
      </div>

      <div className="stage" ref={stage} style={{ "--slot": `${height}px` } as CSSProperties}>
        <div className="window window-app" data-active={place === "app" || undefined}>
          <div className="window-bar">harbourhall.example.com/friday</div>
          <div className="app-body">
            <div className="app-nav" aria-hidden="true">
              <b>Harbour Hall</b>
              <span data-on>Tickets</span>
              <span>Programme</span>
              <span>Visit</span>
            </div>
            <div className="app-main">
              <p className="app-head">Choose your seats</p>
              <div className="slot" data-slot="app" style={{ height }} />
              <div className="app-facts" aria-hidden="true">
                <span>
                  <b>Doors</b> 18:15
                </span>
                <span>
                  <b>Length</b> 90 minutes
                </span>
                <span>
                  <b>Getting in</b> Step-free
                </span>
              </div>
            </div>
          </div>
        </div>
        <div
          className="window window-chat"
          data-active={place === "chat" || undefined}
          data-new={(place === "chat" && !sent) || undefined}
        >
          <div className="chat-side" aria-hidden="true">
            <span>
              <Icon name="write" /> New chat
            </span>
            <span>
              <Icon name="search" /> Search
            </span>
            <small>Recent</small>
            <span data-on={sent || undefined}>{sent ? "Seats for Friday" : "Dinner for six"}</span>
            <span>{sent ? "Dinner for six" : "Trip to Lisbon"}</span>
            <span>{sent ? "Trip to Lisbon" : "Rename a spreadsheet"}</span>
          </div>
          <div className="chat-body">
            <div className="chat-top">
              <b>{sent ? "Seats for Friday" : "New chat"}</b>
              <span>Simulated chat</span>
            </div>
            <p className="chat-hello" aria-hidden="true">
              What can I help you with?
            </p>
            <p className="said" data-sent={sent || undefined}>
              {QUESTION}
            </p>
            <ToolRow busy={!opened && step === 1} />
            <div className="slot" data-slot="chat" data-busy={(sent && !showing) || undefined} style={{ height }} />
            <Reactions />
            <div aria-live="polite" className="replies">
              {asked.map((booking, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the same seats can be asked about twice.
                <div key={index} className="fresh">
                  <p className="said" data-sent>
                    Tell me about my seats.
                  </p>
                  <p>
                    You have {describe(booking.seats).replace(/^./, (letter) => letter.toLowerCase())} for{" "}
                    {NIGHTS[booking.night]}, €{booking.total} in total. The concert starts at 19:00.
                  </p>
                </div>
              ))}
            </div>
            <Composer ready={typed > 0 && !sent}>
              {step === 1 && typed > 0 && !sent ? <b>{QUESTION.slice(0, typed)}</b> : "Ask anything"}
            </Composer>
          </div>
        </div>
        <div ref={live} className="live" data-showing={showing || undefined}>
          <iframe
            key={run.key}
            ref={iframe}
            title="The seat picker, running with sample data"
            src={`${import.meta.env.BASE_URL}demo.html${run.start === "booked" ? `#${BOOKED}` : ""}`}
            style={{ height }}
          />
        </div>
      </div>
    </div>
  );
}
