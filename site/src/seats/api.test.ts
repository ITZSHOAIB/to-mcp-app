import { expect, it } from "vitest";
import { createSeatsApi } from "./api.js";
import type { Seat } from "./hall.js";

const status = (api: ReturnType<typeof createSeatsApi>, id: string) =>
  (api("GET", "/api/nights/fri/seats").body as Seat[]).find((seat) => seat.id === id)?.status;

it("books free seats for one night", () => {
  const api = createSeatsApi();
  expect(status(api, "D5")).toBe("free");
  const { status: code, body } = api("POST", "/api/bookings", { night: "fri", seats: ["D5", "D6"] });
  expect([code, body]).toEqual([201, { night: "fri", seats: ["D5", "D6"], total: 144 }]);
  expect(status(api, "D5")).toBe("yours");
  expect((api("GET", "/api/nights/thu/seats").body as Seat[]).some((seat) => seat.status === "yours")).toBe(false);
});

it("refuses seats that are gone, and changes nothing", () => {
  const api = createSeatsApi();
  expect(api("POST", "/api/bookings", { night: "fri", seats: ["D5", "A1"] }).status).toBe(409);
  expect(status(api, "D5")).toBe("free");
});

it("can start with a booking made", () => expect(status(createSeatsApi(["D5"]), "D5")).toBe("yours"));

it("answers 404 for anything else", () => {
  expect(createSeatsApi()("GET", "/api/customers").status).toBe(404);
  expect(createSeatsApi()("GET", "/api/nights/mon/seats").status).toBe(404);
});
