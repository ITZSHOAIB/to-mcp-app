// The page's facts and words, shared by both versions. Facts come from the README.
import type { BridgeRoute } from "../../src/bridge/bridge.contract.js";

export const LINKS = {
  github: "https://github.com/ITZSHOAIB/to-mcp-app",
  npm: "https://www.npmjs.com/package/to-mcp-app",
  readme: "https://github.com/ITZSHOAIB/to-mcp-app#readme",
  security: "https://github.com/ITZSHOAIB/to-mcp-app/blob/main/docs/research/bridge-auth-security.md",
  example: "https://github.com/ITZSHOAIB/to-mcp-app/tree/main/examples/shadcn",
  license: "https://github.com/ITZSHOAIB/to-mcp-app/blob/main/LICENSE",
};

export const INSTALL = "npm install to-mcp-app";
export const LEAD =
  "Keep the component you have. Add one config file and a build step, and it opens right in the chat.";

export type ConfigPart = { id: string; label: string; start: string; before: string; after: string };
export const CONFIG_PARTS: ConfigPart[] = [
  {
    id: "component",
    label: "Your component",
    start: "import { type Order, OrdersPage }",
    before: "OrdersPage is an ordinary page of your app. It knows nothing about MCP.",
    after: "The same file is bundled and runs in the chat.",
  },
  {
    id: "description",
    label: "When to open it",
    start: "  description:",
    before: "People find the page through your navigation.",
    after: "The model reads this line and opens the view when someone asks for their orders.",
  },
  {
    id: "props",
    label: "Props",
    start: "  props:",
    before: "Your route passes the title in.",
    after: "Your server sends data, and this turns it into the same props.",
  },
  {
    id: "wrapper",
    label: "Providers",
    start: "  wrapper:",
    before: "The router, query client and currency come from your app's root.",
    after: "You declare them once here, because the chat has no app root.",
  },
  {
    id: "actions",
    label: "Callbacks",
    start: "  actions: {",
    before: "onAsk is a callback prop your app handles.",
    after: "Calling it tells the model what is on screen, then posts a message.",
  },
  {
    id: "network",
    label: "Network calls",
    start: "  network: {",
    before: "The component calls fetch on /api/orders.",
    after: "The same calls go through your MCP server, and only these routes are allowed.",
  },
];

/** The part of the example's server the page shows: first and last line. */
export const BUILD_SERVER: [string, string] = ["export function createServer", "}"];

export const ROUTES: BridgeRoute[] = [
  { route: "GET /api/orders" },
  { route: "GET /api/orders/:id" },
  { route: "POST /api/orders/:id/refund", write: true },
];

export type SampleRequest = {
  method: string;
  path: string;
  query?: [string, string][];
  allowed: boolean;
  why: string;
};
export const REQUESTS: SampleRequest[] = [
  { method: "GET", path: "/api/orders/A-100", allowed: true, why: "It matches a route you listed." },
  { method: "POST", path: "/api/orders/A-100/refund", allowed: true, why: "This route has write: true." },
  { method: "DELETE", path: "/api/orders/A-100", allowed: false, why: "No route allows DELETE here." },
  { method: "GET", path: "/api/customers", allowed: false, why: "You never listed this path." },
  { method: "GET", path: "/api/orders/..%2Fadmin", allowed: false, why: "The path could be read two ways." },
  {
    method: "GET",
    path: "/api/orders",
    query: [["export", "all"]],
    allowed: false,
    why: "The route allows no query keys.",
  },
];

export type Verdict = "works" | "setup" | "limited" | "direct" | "no";
export const VERDICTS: Record<Verdict, string> = {
  works: "Works unchanged",
  setup: "Works with setup",
  limited: "Limited by the host",
  direct: "Direct fetch only",
  no: "Not supported",
};
export type Capability = { name: string; verdict: Verdict; note: string };
export const CAPABILITIES: Capability[] = [
  {
    name: "Hooks and context",
    verdict: "works",
    note: "Reducers, refs, portals, Suspense and lazy children work too.",
  },
  { name: "React Query", verdict: "works", note: "So do SWR, axios and tRPC queries. They go through the bridge." },
  { name: "Tailwind", verdict: "works", note: "CSS modules and CSS-in-JS also come through your Vite build." },
  { name: "Images and fonts", verdict: "works", note: "The build inlines relative image and font URLs." },
  { name: "Providers", verdict: "setup", note: "Declare your store, query client, theme or i18n in the wrapper." },
  { name: "Router hooks", verdict: "setup", note: "Add a memory router to the wrapper. Links stay inside the view." },
  { name: "Signed-in user", verdict: "setup", note: "Fill your auth context from server data or a bridged route." },
  { name: "GraphQL", verdict: "setup", note: "Declare POST /graphql as a write route." },
  { name: "WebSockets", verdict: "direct", note: "The bridge does not stream. Use direct fetch, without credentials." },
  { name: "localStorage", verdict: "limited", note: "The host's sandbox limits storage, popups and window.open." },
  {
    name: "Server Components",
    verdict: "no",
    note: "Client components only. The same goes for next/image and next/link.",
  },
];

export type Viewpoint = { id: string; label: string; sees: string; never: string[] };
export const VIEWPOINTS: Viewpoint[] = [
  {
    id: "component",
    label: "Your component",
    sees: '{ "id": "A-100", "item": "Keyboard", "total": 42, "status": "paid" }',
    never: ["Your API's credentials", "Set-Cookie headers"],
  },
  {
    id: "model",
    label: "The model",
    sees: "HTTP 200 GET /api/orders/:id",
    never: ["The response body", "The order's id in the path"],
  },
  {
    id: "api",
    label: "Your API",
    sees: "GET /api/orders/A-100, with the credentials your server adds",
    never: ["The MCP access token", "Cookies from the chat"],
  },
];

export const FAQ = [
  {
    q: "Do I have to change my component?",
    a: "No. You write a config file next to it. If it needs providers from your app's root, you list those in a wrapper.",
  },
  {
    q: "What do I need to run it?",
    a: "React 18.3 or 19, Node 22 or later, Vite 6 or later for the build, and version 2 of the MCP server SDK.",
  },
  {
    q: "My app uses Next.js. Can I still use it?",
    a: "Yes, for client components. The Vite build is a separate config, so your app keeps its own. Server Components and server actions are not supported.",
  },
  {
    q: "Where does it run?",
    a: "It targets Claude and ChatGPT. Other hosts that follow the MCP Apps standard should work, but they are not part of our release checks.",
  },
  {
    q: "Is it ready for production?",
    a: "It is a beta, and the API may change before 1.0. Pin the version you install.",
  },
  {
    q: "Who checks what the user may see?",
    a: "Your server does. Every bridged request is checked against your routes, and your code decides what each user can read or change.",
  },
];

export const AUTHORS = [
  {
    name: "Sohab Sk",
    site: "https://sohab.dev",
    post: "MCP Apps are the future of SaaS",
    href: "https://sohab.dev/blog/mcp-apps-are-the-future-of-saas",
  },
  {
    name: "Smith Gajjar",
    site: "https://www.smithgajjar.dev",
    post: "MCP Apps in a Nutshell",
    href: "https://www.smithgajjar.dev/p/mcp-apps-in-a-nutshell",
  },
];

export const PAINTINGS = [
  {
    by: "Gustave Courbet",
    title: "Panoramic View of the Alps, Les Dents du Midi",
    year: "1877",
    href: "https://clevelandart.org/art/1964.420",
  },
  {
    by: "Frederic Edwin Church",
    title: "Twilight in the Wilderness",
    year: "1860",
    href: "https://clevelandart.org/art/1965.233",
  },
];
