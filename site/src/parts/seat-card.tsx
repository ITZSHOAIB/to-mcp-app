// A small drawing of the seat picker for the explanations. The hero runs the real component.
import { useState } from "react";
import { Chair } from "../seats/chair.js";

const ROWS = [5, 6, 7];
const TAKEN = ["0-1", "1-0", "1-5", "2-4"];
const BEST = ["1-2", "1-3"];

type Props = {
  booked?: boolean;
  onBook?: () => void;
  empty?: boolean;
  plain?: boolean;
  children?: React.ReactNode;
};
export function SeatCard({ booked, onBook, empty, plain, children }: Props) {
  const [picked, setPicked] = useState(BEST);
  const count = picked.length;
  return (
    <div className="card" data-empty={empty || undefined} data-plain={plain || undefined}>
      <div className="card-map">
        {ROWS.map((seats, row) => (
          <div key={seats}>
            {Array.from({ length: seats }, (_, seat) => {
              const id = `${row}-${seat}`;
              const on = picked.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={`Row ${row + 1}, seat ${seat + 1}`}
                  aria-pressed={on && !empty}
                  disabled={empty || booked || TAKEN.includes(id)}
                  style={{ translate: `0 ${-((seat - (seats - 1) / 2) ** 2) * 1.6}px` }}
                  onClick={() => setPicked(on ? picked.filter((other) => other !== id) : [...picked, id])}
                >
                  <Chair />
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <p>
        <b>{empty ? "" : booked ? "You're going" : `${count} ${count === 1 ? "seat" : "seats"}`}</b>
        <b key={count}>{empty ? "" : `€${count * 72}`}</b>
      </p>
      {children ?? (
        <button type="button" className="card-main" onClick={onBook} disabled={booked || count === 0}>
          {booked ? "Booked" : "Book"}
        </button>
      )}
    </div>
  );
}
