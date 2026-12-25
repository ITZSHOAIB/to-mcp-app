import { toMcpApp } from "../../../src/index.js";
import { Panel } from "../host/Panel.js";

export default toMcpApp(Panel, {
  name: "wide_panel",
  description: "Show a panel that can fill the screen.",
  props: () => ({ title: "Panel" }),
  displayModes: ["inline", "fullscreen", "pip"],
});
