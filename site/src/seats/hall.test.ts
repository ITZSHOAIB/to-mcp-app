import { expect, it } from "vitest";
import { bestSeats, HALL, neighbour, placeOf, type Seat } from "./hall.js";

const seats = (taken: string[]): Seat[] =>
  HALL.map(({ id }) => ({ id, status: taken.includes(id) ? "taken" : "free" }));

it("picks seats side by side, near the middle", () => {
  const best = bestSeats(seats([]), 2);
  expect(best).toHaveLength(2);
  const [a, b] = best.map(placeOf);
  expect(a?.row).toBe(b?.row);
  expect((b?.number ?? 0) - (a?.number ?? 0)).toBe(1);
  expect(Math.abs(a?.side ?? 1)).toBeLessThan(0.2);
});

it("never picks a seat that is gone, and says when no group is left", () => {
  const best = bestSeats(seats([]), 3);
  expect(bestSeats(seats(best), 3).some((id) => best.includes(id))).toBe(false);
  expect(bestSeats(seats(HALL.filter(({ number }) => number % 2).map(({ id }) => id)), 2)).toEqual([]);
});

it("keeps every seat inside the hall, without overlaps", () => {
  for (const a of HALL) {
    expect(a.x, a.id).toBeGreaterThan(3);
    expect(a.x, a.id).toBeLessThan(97);
    for (const b of HALL) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} ${b.id}`).toBeGreaterThan(6.5);
  }
});

it("moves between seats with the arrow keys", () => {
  expect(neighbour("D5", "ArrowRight")).toBe("D6");
  expect(neighbour("A1", "ArrowLeft")).toBe("A1");
  expect(neighbour("A1", "ArrowUp")).toBe("A1");
  expect(neighbour("D5", "ArrowDown")).toMatch(/^E[56]$/);
});
