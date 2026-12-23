// The hero's component: pick concert seats, see the view from each one, and book. It is an ordinary React
// component. It fetches its own data and knows nothing about chats.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type KeyboardEvent, useState } from "react";
import type { Booking } from "./api.js";
import { Chair } from "./chair.js";
import { bestSeats, HALL, HEIGHT, neighbour, type Place, placeOf, priceOf, type Seat, totalOf, ZONES } from "./hall.js";
import { View } from "./view.js";
import "./seat-picker.css";

const NIGHTS = [
  { id: "thu", name: "Thursday" },
  { id: "fri", name: "Friday" },
  { id: "sat", name: "Saturday" },
];
const MOST = 4;
const money = (amount: number) => `€${amount}`;
const nightName = (id: string) => NIGHTS.find((night) => night.id === id)?.name ?? id;
/** "Row D, seats 5 and 6", or each seat's code when they are in different rows. */
export function describe(ids: string[]) {
  const places = ids.map(placeOf).filter((place): place is Place => !!place);
  if (places.some(({ row }) => row !== places[0]?.row)) return `Seats ${ids.join(", ")}`;
  const numbers = places.map(({ number }) => String(number));
  const last = numbers.pop();
  return `Row ${places[0]?.row}, ${numbers.length ? `seats ${numbers.join(", ")} and ${last}` : `seat ${last}`}`;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  if (!response.ok) throw new Error(`The request failed with ${response.status}`);
  return response.json();
}

type Props = { night: string; onAsk?: (booking: Booking) => void };
export function SeatPicker({ night: first, onAsk }: Props) {
  const [night, setNight] = useState(first);
  const [picked, setPicked] = useState<string[]>([]);
  const [pointed, setPointed] = useState<string>();
  const [focused, setFocused] = useState("D5");
  const [zone, setZone] = useState<string>();
  const [party, setParty] = useState(2);
  const queries = useQueryClient();
  const seats = useQuery({
    queryKey: ["seats", night],
    queryFn: () => call<Seat[]>(`/api/nights/${night}/seats`),
  });
  const booking = useMutation({
    mutationFn: (ids: string[]) =>
      call<Booking>("/api/bookings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ night, seats: ids }),
      }),
    onSuccess: () => setPicked([]),
    onSettled: () => queries.invalidateQueries({ queryKey: ["seats", night] }),
  });

  const status = new Map(seats.data?.map((seat) => [seat.id, seat.status]));
  const yours = HALL.filter(({ id }) => status.get(id) === "yours").map(({ id }) => id);
  const looking = pointed ?? picked.at(-1) ?? yours[0];
  const from = placeOf(looking ?? "E6") as Place;
  const tip = pointed && status.get(pointed) !== "taken" ? placeOf(pointed) : undefined;
  const toggle = (id: string) => {
    if (status.get(id) !== "free") return;
    setPicked((all) => (all.includes(id) ? all.filter((seat) => seat !== id) : [...all.slice(1 - MOST), id]));
  };
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = neighbour(focused, event.key);
    if (!event.key.startsWith("Arrow")) return;
    event.preventDefault();
    setFocused(next);
    event.currentTarget.querySelector<HTMLElement>(`[data-seat="${next}"]`)?.focus();
  };
  const sorted = HALL.filter(({ id }) => picked.includes(id)).map(({ id }) => id);

  return (
    <article className="seats" aria-label="Night Swim at Harbour Hall">
      <header>
        <div>
          <h2>Night Swim</h2>
          <p>Harbour Hall, 19:00</p>
        </div>
        <fieldset className="seats-nights">
          <legend>Night</legend>
          {NIGHTS.map(({ id, name }) => (
            <label key={id}>
              <input
                type="radio"
                name="night"
                checked={night === id}
                onChange={() => {
                  setNight(id);
                  setPicked([]);
                }}
              />
              <span>
                {name.slice(0, 3)}
                <span className="seats-hidden">{name.slice(3)}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </header>

      <div className="seats-body">
        <div>
          <div className="seats-stage" aria-hidden="true">
            Stage
          </div>
          {seats.isError ? (
            <div className="seats-failed" role="alert">
              <p>The seats didn't load.</p>
              <button type="button" onClick={() => seats.refetch()}>
                Try again
              </button>
            </div>
          ) : (
            // biome-ignore lint/a11y/useSemanticElements: a map of seats, not a form's field set.
            <div
              key={night}
              className="seats-map"
              role="group"
              aria-label="Seats. Use the arrow keys to move."
              aria-busy={seats.isPending}
              data-dim={zone}
              style={{ aspectRatio: `100 / ${HEIGHT}` }}
              onKeyDown={move}
              onPointerLeave={() => setPointed(undefined)}
            >
              {HALL.map((place) => {
                const state = picked.includes(place.id) ? "picked" : (status.get(place.id) ?? "loading");
                return (
                  <button
                    key={place.id}
                    type="button"
                    data-seat={place.id}
                    data-state={state}
                    data-zone={place.zone}
                    data-quiet={(zone && zone !== place.zone) || undefined}
                    tabIndex={place.id === focused ? 0 : -1}
                    aria-pressed={state === "picked"}
                    aria-disabled={state !== "free" && state !== "picked"}
                    aria-label={`Row ${place.row}, seat ${place.number}, ${
                      state === "yours" ? "yours" : state === "taken" ? "taken" : money(priceOf(place.id))
                    }`}
                    style={{
                      left: `${place.x}%`,
                      top: `${(place.y / HEIGHT) * 100}%`,
                      rotate: `${place.turn}deg`,
                      animationDelay: `${place.depth * 260 + Math.abs(place.side) * 120}ms`,
                    }}
                    onPointerEnter={() => setPointed(place.id)}
                    onFocus={() => {
                      setFocused(place.id);
                      setPointed(place.id);
                    }}
                    onBlur={() => setPointed(undefined)}
                    onClick={() => toggle(place.id)}
                  >
                    <Chair />
                  </button>
                );
              })}
              {tip && (
                <span
                  className="seats-tip"
                  aria-hidden="true"
                  style={{ left: `${Math.min(Math.max(tip.x, 12), 88)}%`, top: `${(tip.y / HEIGHT) * 100}%` }}
                >
                  {tip.id} <b>{status.get(tip.id) === "yours" ? "Yours" : money(priceOf(tip.id))}</b>
                </span>
              )}
            </div>
          )}
          {/* biome-ignore lint/a11y/useSemanticElements: buttons that highlight a part of the map. */}
          <div className="seats-zones" role="group" aria-label="Show one area">
            {ZONES.map(({ id, name, price }) => (
              <button
                key={id}
                type="button"
                data-zone={id}
                aria-pressed={zone === id}
                onClick={() => setZone(zone === id ? undefined : id)}
              >
                <Chair /> {name} <b>{money(price)}</b>
              </button>
            ))}
          </div>
        </div>

        <aside>
          <figure>
            <View from={from} />
            <figcaption>
              {looking ? `From row ${from.row}, seat ${from.number}` : "Point at a seat to see its view"}
            </figcaption>
          </figure>
          <div className="seats-panel" aria-live="polite">
            {picked.length > 0 ? (
              <div key="picked" className="seats-choice">
                <ul>
                  {sorted.map((id) => (
                    <li key={id}>
                      <button type="button" onClick={() => toggle(id)} aria-label={`Remove seat ${id}`}>
                        {id} <span aria-hidden="true">×</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p>
                  {booking.isError ? "Someone was faster. Pick other seats." : describe(sorted)}
                  <b key={totalOf(picked)}>{money(totalOf(picked))}</b>
                </p>
                <button
                  type="button"
                  className="seats-main"
                  disabled={booking.isPending}
                  onClick={() => booking.mutate(sorted)}
                >
                  {booking.isPending ? "Booking" : `Book ${picked.length} ${picked.length === 1 ? "seat" : "seats"}`}
                </button>
              </div>
            ) : yours.length > 0 ? (
              <div key="yours" className="seats-ticket">
                <div>
                  <b>You're going</b>
                  <span>{nightName(night)}, 19:00</span>
                  <span>{describe(yours)}</span>
                </div>
                {onAsk && (
                  <button type="button" onClick={() => onAsk({ night, seats: yours, total: totalOf(yours) })}>
                    Ask about my seats
                  </button>
                )}
              </div>
            ) : (
              <div key="none" className="seats-choice">
                <div className="seats-party">
                  <span id="party">How many?</span>
                  <button type="button" aria-label="Fewer" disabled={party === 1} onClick={() => setParty(party - 1)}>
                    −
                  </button>
                  <output aria-labelledby="party">{party}</output>
                  <button type="button" aria-label="More" disabled={party === MOST} onClick={() => setParty(party + 1)}>
                    +
                  </button>
                </div>
                <button
                  type="button"
                  className="seats-main"
                  disabled={!seats.data}
                  onClick={() => setPicked(bestSeats(seats.data ?? [], party))}
                >
                  Find the best {party === 1 ? "seat" : party}
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>
    </article>
  );
}
