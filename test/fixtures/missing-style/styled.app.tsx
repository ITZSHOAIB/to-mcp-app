import { toMcpApp } from "../../../src/index.js";
// Loads fine when the build reads the config (stylesheets are stubbed there),
// then fails in the browser build because the file does not exist.
import "./missing.css";

export default toMcpApp(() => <p>styled</p>, {
  name: "styled",
  description: "Imports a stylesheet that does not exist.",
  props: () => ({}),
});
