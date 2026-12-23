import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { mcpApps } from "to-mcp-app/vite";
import { defineConfig } from "vite";

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), tailwindcss(), mcpApps({ apps: "*.app.tsx", outDir: "dist/mcp" })],
});
