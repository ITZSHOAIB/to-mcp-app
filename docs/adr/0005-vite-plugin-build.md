# Vite plugin as the build step

The build is a Vite plugin (`to-mcp-app/vite`), usable as a separate build config even in non-Vite apps such as Next.js. Existing components depend on the app's CSS pipeline (Tailwind, PostCSS) and path aliases; Vite reproduces those, while a bespoke esbuild CLI (what the prototype used) would not. A CLI wrapper can come later if users ask for one.
