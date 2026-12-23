// The view from a seat: one photo of a hall, moved closer, aside and turned to match the seat.

import type { Place } from "./hall.js";
import photo from "./hall.webp";

export function View({ from: { depth, side } }: { from: Place }) {
  const scale = 2.5 - depth * 1.28;
  return (
    <div className="view">
      <img
        src={photo}
        alt=""
        style={{ transform: `perspective(700px) rotateY(${side * 16}deg) scale(${scale}) translateX(${side * -5}%)` }}
      />
    </div>
  );
}
