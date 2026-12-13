import { toMcpApp } from "../../../src/index.js";
import { Notes } from "./Notes.js";

export default toMcpApp(Notes, {
  name: "notes",
  description: "Show the user's notes.",
  props: (data: { notes: string[] }) => ({ notes: data.notes, onAdd: () => {} }),
  actions: { onAdd: { tool: true, args: (text: string) => ({ text }) } },
});
