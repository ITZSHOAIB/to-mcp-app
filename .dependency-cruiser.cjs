// ADR 0013: features on top, environment as the file suffix.
// Each comment is what an agent sees when the rule fails, so it is written as an instruction.
module.exports = {
  forbidden: [
    {
      name: "client-imports-client-or-contract",
      severity: "error",
      comment:
        "A .client file runs in the browser View. Import only .client or .contract files; move shared types into a .contract file.",
      from: { path: "\\.client\\.tsx?$" },
      to: { path: "\\.(server|build)\\.tsx?$" },
    },
    {
      name: "server-imports-server-or-contract",
      severity: "error",
      comment:
        "A .server file runs in Node and never loads React or browser code. Import only .server or .contract files.",
      from: { path: "\\.server\\.tsx?$" },
      to: { path: "\\.(client|build)\\.tsx?$" },
    },
    {
      name: "build-imports-build-or-contract",
      severity: "error",
      comment: "A .build file runs in Vite. Import only .build or .contract files.",
      from: { path: "\\.build\\.tsx?$" },
      to: { path: "\\.(client|server)\\.tsx?$" },
    },
    {
      name: "contract-stays-environment-free",
      severity: "error",
      comment:
        "A .contract file is shared by every environment. Import only other .contract files and plain libraries.",
      from: { path: "\\.contract\\.tsx?$" },
      to: { path: "\\.(client|server|build)\\.tsx?$" },
    },
    {
      name: "entry-matches-environment",
      severity: "error",
      comment:
        "src/index.ts is the browser entry, src/server.ts the Node entry, src/vite.ts the build entry. Re-export only files of the matching suffix (or .contract).",
      from: { path: "^src/(server|vite)\\.ts$" },
      to: { path: "\\.client\\.tsx?$" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsConfig: { fileName: "tsconfig.json" },
    exclude: { path: "\\.test\\.tsx?$" },
  },
};
