import react from "@vitejs/plugin-react";
import { mcpApps } from "to-mcp-app/vite";
import { defineConfig } from "vite";

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), mcpApps({ apps: "checks/*.app.tsx", outDir: "dist" })],
});
