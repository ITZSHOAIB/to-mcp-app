// The page's facts and words. Facts come from the README.
import type { Permission } from "./parts/rules.js";

export const LINKS = {
  github: "https://github.com/ITZSHOAIB/to-mcp-app",
  npm: "https://www.npmjs.com/package/to-mcp-app",
  // The docs are part of this site, one folder down.
  docs: "docs/",
  security: "docs/security/",
  example: "https://github.com/ITZSHOAIB/to-mcp-app/tree/main/examples/shadcn",
  license: "https://github.com/ITZSHOAIB/to-mcp-app/blob/main/LICENSE",
};

export const INSTALL = "npm install to-mcp-app";
export const LEAD =
  "An MCP App is a working screen that opens inside a chat, like Claude or ChatGPT.\nIt uses the React component you already have, unchanged.";

/** What a component is missing inside a chat, and what to-mcp-app does about it. */
export const GAPS = [
  {
    id: "data",
    name: "Its data",
    without: "The chat blocks calls to your API, so the screen stays empty.",
    with: "Its calls travel through your server and come back with the seats.",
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

/** The parts of the seat picker's setup files the page shows: first and last line. */
export const CONFIG_START = "export default toMcpApp";
export const BUILD_START = "export default defineConfig";
export const SERVER_START = "export function createServer";

export const SETUP = [
  {
    id: "describe",
    name: "Describe it",
    plain: "Write one small file that names your component and says when a chat should open it.",
    file: "seats.app.tsx",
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
    plain: "Add it to your MCP server, the program Claude and ChatGPT connect to. Then ask for seats.",
    file: "server.ts",
  },
] as const;

export const PERMISSIONS: [Permission, ...Permission[]] = [
  {
    id: "see",
    name: "See the seats",
    off: "Seeing the seats isn't on your list.",
    rule: { route: "GET /api/nights/:night/seats" },
    method: "GET",
    path: "/api/nights/fri/seats",
  },
  {
    id: "book",
    name: "Book seats",
    off: "Booking isn't on your list.",
    rule: { route: "POST /api/bookings", write: true },
    method: "POST",
    path: "/api/bookings",
  },
  {
    id: "cancel",
    name: "Cancel a booking",
    off: "Cancelling isn't on your list.",
    rule: { route: "DELETE /api/bookings/:id", write: true },
    method: "DELETE",
    path: "/api/bookings/1042",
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
    a: "We tested it in ChatGPT and in Claude on the web, desktop and Android. The Claude iOS app is not tested yet. Other hosts that follow the MCP Apps standard should work, but we do not test them.",
  },
  {
    q: "Is it ready for production?",
    a: "Version 0.1 is out. The API may still change before 1.0, so pin the version you install.",
  },
  {
    q: "Who checks what the user may see?",
    a: "Your server does. Every bridged request is checked against your routes, and your code decides what each user can read or change.",
  },
];

export const FOOTER = [
  {
    title: "Docs",
    links: [
      { name: "Quick start", href: "docs/quick-start/" },
      { name: "App config", href: "docs/app-config/" },
      { name: "Network bridge", href: "docs/network-bridge/" },
      { name: "Security", href: LINKS.security },
      { name: "All docs", href: LINKS.docs },
    ],
  },
  {
    title: "Project",
    links: [
      { name: "GitHub", href: LINKS.github },
      { name: "npm", href: LINKS.npm },
      { name: "Releases", href: `${LINKS.github}/releases` },
      { name: "MIT licence", href: LINKS.license },
    ],
  },
  {
    title: "Read",
    links: [
      { name: "MCP Apps are the future of SaaS", href: "https://sohab.dev/blog/mcp-apps-are-the-future-of-saas" },
      { name: "MCP Apps in a Nutshell", href: "https://www.smithgajjar.dev/p/mcp-apps-in-a-nutshell" },
    ],
  },
  {
    title: "Made by",
    links: [
      { name: "Sohab Sk", href: "https://sohab.dev" },
      { name: "Smith Gajjar", href: "https://www.smithgajjar.dev" },
    ],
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

export const PHOTO = {
  by: "Manuel Nägeli",
  href: "https://unsplash.com/photos/people-watching-orchestra-p60mNTW5glI",
};
