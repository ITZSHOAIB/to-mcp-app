// Sets up the manual run of #19 (docs/research/external-app.md): clones the external app at its pinned commit
// outside this repo, installs a local pack of this package, adds the three files the app needs, and builds it
// with VITE_API_URL unset, so the component's calls are same-origin. Safe to run again.
// Needs git, bun, corepack and Docker (the app's backend runs from its own compose file).
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const PIN = "a79cf1cd4c4b3884b24a9361844726736ae423fb";
const repo = resolve(import.meta.dirname, "../..");
const files = join(import.meta.dirname, "files");
const outside = resolve(process.env.EXTERNAL_APP_DIR ?? join(tmpdir(), "to-mcp-app-external"));
const app = join(outside, "full-stack-fastapi-template");
const frontend = join(app, "frontend");

const run = (command, args, cwd, env = process.env) => {
  console.log(`\n$ ${command} ${args.join(" ")}   (${cwd})`);
  const done = spawnSync(command, args, { cwd, env, stdio: "inherit", shell: process.platform === "win32" });
  if (done.status !== 0) throw new Error(`${command} ${args.join(" ")} failed`);
};

mkdirSync(outside, { recursive: true });
if (!existsSync(app)) run("git", ["clone", "https://github.com/fastapi/full-stack-fastapi-template.git"], outside);
run("git", ["checkout", "--quiet", PIN], app);

// The backend comes first, on the template as cloned: its image builds the template's own frontend from
// frontend/package.json and type-checks all of frontend/src, so our additions would break that build.
const running = await fetch("http://localhost:8000/api/v1/utils/health-check/").then(
  (response) => response.ok,
  () => false,
);
if (!running) {
  run("git", ["checkout", "--", "bun.lock", "frontend/package.json"], app);
  rmSync(join(frontend, "src/mcp"), { recursive: true, force: true });
  rmSync(join(frontend, "vite.mcp.config.ts"), { force: true });
  run("docker", ["compose", "up", "-d", "--build", "--wait", "db", "backend"], app);
  // Tables and the first superuser: the template has no compose service for this step.
  run("docker", ["compose", "exec", "-T", "backend", "bash", "scripts/prestart.sh"], app);
}

// The tarball is what a user installs: only the built files, through the package's own exports.
run("corepack", ["pnpm", "build"], repo);
run("corepack", ["pnpm", "pack", "--pack-destination", outside], repo);
const tarball = join(outside, readdirSync(outside).filter((name) => /^to-mcp-app-.*\.tgz$/.test(name))[0] ?? "");

run("bun", ["install"], frontend);
run("bun", ["add", tarball, "@modelcontextprotocol/ext-apps@2.1.0", "zod@^4"], frontend);

mkdirSync(join(frontend, "src/mcp"), { recursive: true });
copyFileSync(join(files, "items.app.tsx"), join(frontend, "src/mcp/items.app.tsx"));
copyFileSync(join(files, "providers.tsx"), join(frontend, "src/mcp/providers.tsx"));
copyFileSync(join(files, "vite.mcp.config.ts"), join(frontend, "vite.mcp.config.ts"));

const { VITE_API_URL: _unset, ...env } = process.env;
run("bunx", ["vite", "build", "--config", "vite.mcp.config.ts"], frontend, env);

console.log(`\nBuilt, and the backend is up. Run it in the fake host:`);
console.log(`  EXTERNAL_APP_FRONTEND=${frontend} corepack pnpm external`);
