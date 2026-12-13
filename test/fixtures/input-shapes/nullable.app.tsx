import { z } from "zod";
import { toMcpApp } from "../../../src/index.js";

export default toMcpApp(() => null, {
  name: "nullable",
  description: "The nullable input shape.",
  input: z.object({ filter: z.object({ status: z.string() }).nullable() }),
  props: (_: { filter: { status: string } | null }) => ({}),
});
