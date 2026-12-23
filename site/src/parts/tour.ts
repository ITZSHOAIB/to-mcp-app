// The hero's tour: which scene each step shows, and when the running component can simply carry on.
export type Place = "app" | "chat";
export type Start = "paid" | "refunded";

export const STEPS: { label: string; place: Place; start: Start; time: number }[] = [
  { label: "Your app today", place: "app", start: "paid", time: 3400 },
  { label: "Someone asks in a chat", place: "chat", start: "paid", time: 5000 },
  { label: "They use it right there", place: "chat", start: "paid", time: 7800 },
  { label: "Your app is up to date", place: "app", start: "refunded", time: 4200 },
];

export const placeOf = (step: number): Place => STEPS[step]?.place ?? "app";
export const nextStep = (step: number) => (step + 1) % STEPS.length;

/** The state to restart the component in, or undefined when it can carry on as it is. */
export function startFor(from: number, to: number, touched: boolean): Start | undefined {
  return to === from + 1 && !touched ? undefined : STEPS[to]?.start;
}
