import { toMcpApp } from "../../../src/index.js";
import { Panel } from "./Panel.js";

export default toMcpApp(Panel, {
  name: "panel",
  description: "Show a panel.",
  props: () => ({ title: "Panel" }),
});
