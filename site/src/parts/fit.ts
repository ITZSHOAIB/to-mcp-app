// "Will your component work?": what it uses, the answer, and the config that makes it work.
export type Need = {
  id: string;
  name: string;
  note: string;
  /** Lines the config needs. Without any, it works unchanged, or `answer` says otherwise. */
  wrap?: [open: string, close: string];
  route?: string;
  direct?: string;
  answer?: "careful" | "no";
};

export const NEEDS: Need[] = [
  { id: "hooks", name: "Hooks and context", note: "Refs, portals, Suspense and lazy children work too." },
  { id: "styles", name: "Tailwind or CSS", note: "CSS modules and CSS-in-JS also come through your Vite build." },
  { id: "images", name: "Images and fonts", note: "The build packs relative images and fonts into the file." },
  {
    id: "api",
    name: "Calls to your API",
    note: "List the calls it may make. Your server lets only those through.",
    route: '{ route: "GET /api/seats" }',
  },
  {
    id: "query",
    name: "React Query",
    note: "Add its provider, the same one your app uses.",
    wrap: ["<QueryClientProvider client={queries}>", "</QueryClientProvider>"],
  },
  {
    id: "router",
    name: "Router hooks",
    note: "Add a memory router. Links then stay inside the component.",
    wrap: ["<MemoryRouter>", "</MemoryRouter>"],
  },
  {
    id: "user",
    name: "Signed-in user",
    note: "Add your own user provider, and fill it with data from your server.",
    wrap: ["<UserProvider>", "</UserProvider>"],
  },
  {
    id: "graphql",
    name: "GraphQL",
    note: "It goes through your server like any other call.",
    route: '{ route: "POST /graphql", write: true }',
  },
  {
    id: "stream",
    name: "Live updates",
    note: "Streams connect straight to a public address, without sign-in details.",
    direct: '"https://live.example.com"',
  },
  {
    id: "storage",
    name: "localStorage",
    note: "The chat may limit it, so don't rely on it to remember things.",
    answer: "careful",
  },
  {
    id: "server",
    name: "Server Components",
    note: "Only client components can run in a chat. Move the part people click into one.",
    answer: "no",
  },
];

export const PRESETS = [
  { name: "Seat picker", uses: ["hooks", "styles", "api", "query"] },
  { name: "Live dashboard", uses: ["hooks", "styles", "api", "query", "user", "stream"] },
  { name: "Settings form", uses: ["hooks", "styles", "graphql", "router", "user", "storage"] },
  { name: "Next.js page", uses: ["hooks", "styles", "images", "server"] },
];

export type Line = { text: string; added?: boolean };

export function setupFor(uses: string[]) {
  const used = NEEDS.filter(({ id }) => uses.includes(id));
  const wraps = used.flatMap(({ wrap }) => (wrap ? [wrap] : []));
  const routes = used.flatMap(({ route }) => (route ? [route] : []));
  const direct = used.flatMap((need) => (need.direct ? [need.direct] : []));
  const line = (depth: number, text: string, added?: boolean): Line => ({ text: "  ".repeat(depth) + text, added });
  const lines: Line[] = [
    line(0, "toMcpApp(YourComponent, {"),
    line(1, 'name: "your_app",'),
    line(1, 'description: "Say when a chat should open it.",'),
    line(1, "props: () => ({}),"),
  ];
  if (wraps.length) {
    lines.push(line(1, "wrapper: ({ children }) => ("));
    wraps.forEach(([open], index) => {
      lines.push(line(2 + index, open, true));
    });
    lines.push(line(2 + wraps.length, "{children}"));
    [...wraps].reverse().forEach(([, close], index) => {
      lines.push(line(1 + wraps.length - index, close, true));
    });
    lines.push(line(1, "),"));
  }
  if (routes.length || direct.length) {
    lines.push(line(1, "network: {"));
    if (routes.length)
      lines.push(line(2, "routes: ["), ...routes.map((route) => line(3, `${route},`, true)), line(2, "],"));
    if (direct.length) lines.push(line(2, `direct: [${direct.join(", ")}],`, true));
    lines.push(line(1, "},"));
  }
  lines.push(line(0, "});"));
  const answers = used.map(({ answer }) => answer);
  return {
    answer: answers.includes("no")
      ? ("no" as const)
      : answers.includes("careful")
        ? ("careful" as const)
        : ("yes" as const),
    additions: wraps.length + routes.length + direct.length,
    used,
    lines,
  };
}
