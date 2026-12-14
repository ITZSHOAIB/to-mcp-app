import { z } from "zod";
import { toMcpApp } from "../../../src/index.js";

export default toMcpApp(() => null, {
  name: "nested",
  description: "The nested input shape.",
  input: z.object({ filter: z.object({ status: z.string() }), tags: z.array(z.object({ id: z.string() })) }),
  props: (_: { filter: { status: string }; tags: { id: string }[] }) => ({}),
});
