import { toMcpApp } from "../../../src/index.js";
import { Brand } from "./Brand.js";

export default toMcpApp(Brand, {
  name: "brand",
  description: "Show the brand header.",
  props: () => ({}),
});
