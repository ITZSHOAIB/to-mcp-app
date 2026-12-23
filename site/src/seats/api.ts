// A stand-in for your API, in memory.
import { HALL, type Seat, totalOf } from "./hall.js";

export type Booking = { night: string; seats: string[]; total: number };

/** One text per row, front to back. An x is a seat someone else has. */
const SOLD: Record<string, string[]> = {
  thu: [
    "x..xx..",
    "..xx...x",
    "...x..xx.",
    "x...x.....",
    "..xx....x..",
    ".....xx.....",
    "x.........xx",
    "..x....xx....",
  ],
  fri: [
    "xxx.xxx",
    "xx.xx.xx",
    "x.xxx..xx",
    "..xx..xxx.",
    "x..xxxx.xx.",
    "..xxx..xx.xx",
    ".xx...xxx...",
    "...xx......x.",
  ],
  sat: [
    "xxxxxxx",
    "xxxxxxxx",
    "xx.xxxxxx",
    "xxxxx.xxxx",
    "xxx..xxxxxx",
    "xxxxxxxx.xxx",
    "x.xxxx..xxxx",
    "xx..xxxxxx.xx",
  ],
};

export function createSeatsApi(booked: string[] = []) {
  const nights = Object.fromEntries(
    Object.entries(SOLD).map(([night, rows]) => {
      const sold = rows.join("");
      return [night, HALL.map(({ id }, index): Seat => ({ id, status: sold[index] === "x" ? "taken" : "free" }))];
    }),
  );
  const book = (night: string, ids: string[]) => {
    const seats = nights[night]?.filter(({ id }) => ids.includes(id)) ?? [];
    if (!seats.length || seats.length !== ids.length || seats.some(({ status }) => status !== "free")) return false;
    for (const seat of seats) seat.status = "yours";
    return true;
  };
  if (booked.length) book("fri", booked);
  return (method: string, path: string, body?: unknown): { status: number; body: unknown } => {
    const seats = nights[/^\/api\/nights\/(\w+)\/seats$/.exec(path)?.[1] ?? ""];
    if (method === "GET" && seats) return { status: 200, body: seats };
    if (method !== "POST" || path !== "/api/bookings") return { status: 404, body: { error: "not found" } };
    const { night, seats: ids } = body as Booking;
    if (!book(night, ids)) return { status: 409, body: { error: "seats already taken" } };
    return { status: 201, body: { night, seats: ids, total: totalOf(ids) } satisfies Booking };
  };
}
