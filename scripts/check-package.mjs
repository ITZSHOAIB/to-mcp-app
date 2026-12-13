// After `pnpm build`: every export in package.json points at built files, and the Node
// entries load through the package's own name (as a user's import would).
import { existsSync, readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const problems = [];

for (const [subpath, target] of Object.entries(pkg.exports)) {
  if (typeof target === "string") continue;
  for (const file of [target.types, target.default]) {
    if (!existsSync(new URL(`../${file}`, import.meta.url))) problems.push(`${subpath}: ${file} is missing`);
  }
}

for (const entry of ["to-mcp-app", "to-mcp-app/server", "to-mcp-app/vite"]) {
  try {
    const mod = await import(entry);
    if (!Object.keys(mod).length) problems.push(`${entry}: exports nothing`);
  } catch (error) {
    problems.push(`${entry}: ${error.message}`);
  }
}

if (problems.length) {
  console.error(`Package check failed:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`Package check passed: ${Object.keys(pkg.exports).length} exports.`);
