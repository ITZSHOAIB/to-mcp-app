// The page's facts and words. Facts come from the README.
import type { Permission } from "./parts/rules.js";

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
  "An MCP App is a working screen that opens inside a chat, like Claude or ChatGPT. Make one from a React component you already have.";

/** What a component is missing inside a chat, and what to-mcp-app does about it. */
export const GAPS = [
  {
    id: "data",
    name: "Its data",
    without: "The chat blocks calls to your API, so the screen stays empty.",
    with: "Its calls travel through your server and come back with the orders.",
  },
  {
    id: "buttons",
    name: "Its buttons",
    without: "A click has nowhere to go. Your app isn't there to handle it.",
    with: "A click reaches your API, or starts a message in the chat.",
  },
  {
    id: "look",
    name: "Its look",
    without: "It ignores the chat's dark theme and stands out.",
    with: "It follows the chat's light or dark theme and colours.",
  },
] as const;

/** The parts of the example's source the page shows: first and last line. */
export const CONFIG_START = "export default toMcpApp";
export const BUILD_START = "export default defineConfig";
export const SERVER_START = "export function createServer";

export const SETUP = [
  {
    id: "describe",
    name: "Describe it",
    plain: "Write one small file that names your component and says when a chat should open it.",
    file: "orders.app.tsx",
  },
  {
    id: "build",
    name: "Build it",
    plain: "Run one build command. Your component becomes a single file that a chat can open.",
    file: "vite.mcp.config.ts",
  },
  {
    id: "serve",
    name: "Serve it",
    plain: "Add it to your MCP server, the program Claude and ChatGPT connect to. Then ask for your orders.",
    file: "server.ts",
  },
] as const;

export const PERMISSIONS: [Permission, ...Permission[]] = [
  {
    id: "see",
    name: "See an order",
    off: "Seeing an order isn't on your list.",
    rule: { route: "GET /api/orders/:id" },
    method: "GET",
    path: "/api/orders/A-100",
  },
  {
    id: "refund",
    name: "Refund an order",
    off: "Refunding isn't on your list.",
    rule: { route: "POST /api/orders/:id/refund", write: true },
    method: "POST",
    path: "/api/orders/A-100/refund",
  },
  {
    id: "delete",
    name: "Delete an order",
    off: "Deleting isn't on your list.",
    rule: { route: "DELETE /api/orders/:id", write: true },
    method: "DELETE",
    path: "/api/orders/A-100",
  },
  {
    id: "customers",
    name: "See all customers",
    off: "The customer list isn't on your list.",
    rule: { route: "GET /api/customers" },
    method: "GET",
    path: "/api/customers",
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

export const FAQ = [
  {
    q: "What is MCP?",
    a: "The Model Context Protocol, an open standard that connects AI chats to other tools and data. MCP Apps are the part of it that lets a tool show a screen instead of only text.",
  },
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
