# One config compiles to HTML and a manifest

Each app is defined once, in a `*.app.tsx` file. The Vite build turns it into the app's single-file HTML and a `manifest.json` (tool names, action schemas, bridge routes, CSP, text fallback), and the server registers apps from the manifest. The server never imports React or the component, and a mismatch between client and server is caught at build time instead of in a host.
