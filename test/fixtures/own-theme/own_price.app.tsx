import { toMcpApp } from "../../../src/index.js";
import { Price } from "../themed/Price.js";
import { Providers } from "../themed/providers.js";

export default toMcpApp(Price, {
  name: "own_price",
  description: "Show a price in the app's own colors.",
  props: (data: { amount: number }) => ({ amount: data.amount }),
  wrapper: Providers,
  theme: false,
});
