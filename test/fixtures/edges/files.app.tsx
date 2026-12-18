import { toMcpApp } from "../../../src/index.js";
import { Files } from "./Files.js";

export default toMcpApp(Files, {
  name: "files",
  description: "Show the user's files.",
  props: (data: { heading: string }) => ({ heading: data.heading }),
  network: {
    routes: [
      { route: "GET /api/files/:id" },
      { route: "POST /api/files", write: true },
      { route: "DELETE /api/files/:id", write: true },
    ],
    direct: ["https://cdn.test"],
  },
});
