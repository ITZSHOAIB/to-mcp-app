// Builds a fixture folder with mcpApps() into a fresh temporary folder.

import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build, type InlineConfig } from "vite";
import { mcpApps } from "../src/vite.js";

export async function buildFixture(fixture: string, into?: string, extra: InlineConfig = {}): Promise<string> {
  const outDir = into ?? (await mkdtemp(join(tmpdir(), `to-mcp-app-${fixture}-`)));
  await build({
    root: fileURLToPath(new URL(`./fixtures/${fixture}`, import.meta.url)),
    configFile: false,
    ...extra,
    logLevel: "silent",
    plugins: [react(), mcpApps({ apps: "*.app.tsx", outDir })],
  });
  return outDir;
}
