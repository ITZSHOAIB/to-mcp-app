import { z } from "zod";
import { toMcpApp } from "../../../src/index.js";

export default toMcpApp(() => null, {
  name: "loose",
  description: "The loose input shape.",
  input: z.object({ a: z.string() }).catchall(z.string()),
  props: (_: Record<string, string>) => ({}),
});
