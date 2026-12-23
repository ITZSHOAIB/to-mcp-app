import { toMcpApp } from "to-mcp-app";
import type { Booking } from "./api.js";
import { Providers } from "./providers.js";
import { describe, SeatPicker } from "./seat-picker.js";

export default toMcpApp(SeatPicker, {
  name: "seats",
  description: "Show the free seats for a night. The user can pick and book them.",
  props: (data: { night: string }) => ({ night: data.night }),
  wrapper: Providers,
  actions: {
    onAsk: ({ night, seats, total }: Booking) => ({
      context: `Booked for ${night}: ${describe(seats)}, ${total} EUR.`,
      message: "Tell me about my seats.",
    }),
  },
  network: {
    // What it may ask your server for. Anything else is refused.
    routes: [
      // Reading the seats
      { route: "GET /api/nights/:night/seats" },
      // Booking them. Changing anything needs `write`.
      { route: "POST /api/bookings", write: true },
    ],
  },
});
