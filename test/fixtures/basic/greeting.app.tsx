import { toMcpApp } from "../../../src/index.js";
import { Greeting } from "./Greeting.js";

export default toMcpApp(Greeting, {
  name: "greeting",
  description: "Greet the user by name.",
  props: (data: { name: string }) => ({ name: data.name }),
});
