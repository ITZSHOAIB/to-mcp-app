import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { docs } from "./src/docs/plugin.js";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: import.meta.dirname,
  base: "/to-mcp-app/",
  resolve: { alias: { "@": here("../examples/shadcn/src") } },
  plugins: [react(), tailwindcss(), docs()],
  server: { port: 4321, strictPort: true },
  build: { rollupOptions: { input: [here("index.html"), here("demo.html"), here("docs/index.html")] } },
});
