import { toMcpApp } from "../../../src/index.js";
import { Price } from "./Price.js";
import { Providers } from "./providers.js";

export default toMcpApp(Price, {
  name: "price",
  description: "Show a price.",
  props: (data: { amount: number }) => ({ amount: data.amount }),
  wrapper: Providers,
});
