import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react-swc";
import { mcpApps } from "to-mcp-app/vite";
import { defineConfig } from "vite";

export default defineConfig({
  root: import.meta.dirname,
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  plugins: [react(), tailwindcss(), mcpApps({ apps: "src/mcp/*.app.tsx", outDir: "dist/mcp" })],
});
