// A project with its own config file, whose alias an app config relies on.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: { alias: { "#lib": fileURLToPath(new URL("./lib", import.meta.url)) } },
});
