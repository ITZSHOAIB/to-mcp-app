import { toMcpApp } from "../../../src/index.js";

// Touches the DOM at import time, which the build cannot do in Node.
const width = window.innerWidth;

export default toMcpApp(() => <p>{width}</p>, {
  name: "broken",
  description: "Crashes on import.",
  props: () => ({}),
});
