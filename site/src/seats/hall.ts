// The hall's shape: curved rows facing a stage. Positions are percentages of the map's width.
export type Status = "free" | "taken" | "yours";
export type Seat = { id: string; status: Status };
export type Place = {
  id: string;
  row: string;
  /** 0 at the front, 1 at the back. */
  depth: number;
  number: number;
  /** -1 at the far left, 1 at the far right. */
  side: number;
  x: number;
  y: number;
  turn: number;
  zone: Zone;
};

export const ZONES = [
  { id: "front", name: "Front", price: 95 },
  { id: "middle", name: "Middle", price: 72 },
  { id: "back", name: "Back", price: 48 },
] as const;
export type Zone = (typeof ZONES)[number]["id"];

const ROWS: [string, number, Zone][] = [
  ["A", 7, "front"],
  ["B", 8, "front"],
  ["C", 9, "middle"],
  ["D", 10, "middle"],
  ["E", 11, "middle"],
  ["F", 12, "back"],
  ["G", 12, "back"],
  ["H", 13, "back"],
];
const PITCH = 7.9;
const RADIUS = 58;
const GAP = 7.9;

export const HALL: Place[] = ROWS.flatMap(([row, count, zone], index) =>
  Array.from({ length: count }, (_, seat) => {
    const radius = RADIUS + index * GAP;
    const angle = ((seat - (count - 1) / 2) * PITCH) / radius;
    return {
      id: `${row}${seat + 1}`,
      row,
      depth: index / (ROWS.length - 1),
      number: seat + 1,
      side: ((seat - (count - 1) / 2) * PITCH) / 44,
      x: 50 + radius * Math.sin(angle),
      y: radius * Math.cos(angle) - 50,
      turn: (-angle * 180) / Math.PI,
      zone,
    };
  }),
);
/** The map's height, as a percentage of its width. */
export const HEIGHT = 68;

const byId = new Map(HALL.map((place) => [place.id, place]));
export const placeOf = (id: string) => byId.get(id);
export const priceOf = (id: string) => ZONES.find(({ id: zone }) => zone === placeOf(id)?.zone)?.price ?? 0;
export const totalOf = (ids: string[]) => ids.reduce((sum, id) => sum + priceOf(id), 0);

/** The best free seats side by side: central, and a few rows back. Empty when no such group is left. */
export function bestSeats(seats: Seat[], count: number): string[] {
  const free = new Set(seats.filter(({ status }) => status === "free").map(({ id }) => id));
  let best: { ids: string[]; score: number } = { ids: [], score: Number.POSITIVE_INFINITY };
  HALL.forEach((first, index) => {
    const group = HALL.slice(index, index + count);
    if (group.length < count || group.some(({ id, row }) => row !== first.row || !free.has(id))) return;
    const middle = group.reduce((sum, { side }) => sum + side, 0) / count;
    const score = Math.abs(middle) + Math.abs(first.depth - 0.4);
    if (score < best.score) best = { ids: group.map(({ id }) => id), score };
  });
  return best.ids;
}

/** The seat an arrow key moves to; the same seat at an edge. */
export function neighbour(id: string, key: string): string {
  const from = placeOf(id);
  if (!from) return id;
  const across = { ArrowLeft: -1, ArrowRight: 1 }[key];
  if (across) return placeOf(`${from.row}${from.number + across}`)?.id ?? id;
  const along = { ArrowUp: -1, ArrowDown: 1 }[key];
  const row = ROWS[ROWS.findIndex(([name]) => name === from.row) + (along ?? 0)]?.[0];
  if (!along || !row) return id;
  return HALL.filter((place) => place.row === row).reduce((near, place) =>
    Math.abs(place.x - from.x) < Math.abs(near.x - from.x) ? place : near,
  ).id;
}
