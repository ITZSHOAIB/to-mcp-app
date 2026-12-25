import { z } from "zod";
import { toMcpApp } from "../../../src/index.js";
import { Form } from "./Form.js";

export default toMcpApp(Form, {
  name: "form",
  description: "Show a form.",
  props: () => ({}),
  actions: {
    onSave: {
      tool: { input: z.object({ text: z.string() }) },
      args: (text: string) => {
        if (text === "broken") throw new Error("these arguments cannot be built");
        return { text };
      },
    },
    onTell: (text: string) => ({ context: text }),
  },
});
