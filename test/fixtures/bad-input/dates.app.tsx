import { z } from "zod";
import { toMcpApp } from "../../../src/index.js";

// A Date has no JSON Schema form, so the open tool's input cannot go in the manifest.
export default toMcpApp(() => null, {
  name: "dates",
  description: "x",
  input: z.object({ since: z.date() }),
  props: () => ({}),
});
