// The threat model's map (#17): every row of the table in docs/research/bridge-auth-security.md names the tests
// that cover the library's part of it, and says what lies outside the library and why. This file fails when a
// row is added or renamed in the research, a named test no longer exists, or a test file would not run in CI.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Covered = {
  /** Test titles as written in each file (`%s` and all), so a renamed test breaks the map. */
  tests: Record<string, string[]>;
  /** The part no library test can reach: who owns it, and why it is out of reach. */
  outside?: string;
};

const BRIDGE = "src/bridge/bridge.server.test.ts";
const ROUTES = "src/bridge/routes.server.test.ts";
const UPSTREAM = "src/bridge/upstream.server.test.ts";
const APP = "src/app/app.server.test.ts";
const CONFIG = "src/app/app.contract.test.ts";
const DIRECT = "src/direct/direct.server.test.ts";
const BRIDGE_E2E = "test/bridge.e2e.test.ts";
const EDGES_E2E = "test/edges.e2e.test.ts";

const THREAT_MODEL: Record<string, Covered> = {
  "Bridge tool called outside the View": {
    tests: {
      [BRIDGE]: [
        "is registered as an app-only tool of the app's View",
        "denies %s without calling forward",
        "refuses arguments outside its input schema without calling forward",
        "runs before forward, with the request and the user, and lets the call through on true",
      ],
      [APP]: [
        "runs the handler on every call, with the caller's auth, because app-only visibility is not access control",
      ],
    },
    outside: "Per-user and per-route authorization is the server developer's, in `getUserId`, `allow` and `forward`.",
  },
  "Prompt-injected model calls app-only tool": {
    tests: {
      [BRIDGE]: ["denies %s without calling forward"],
      [APP]: [
        "runs the handler on every call, with the caller's auth, because app-only visibility is not access control",
      ],
    },
    outside:
      "A host should refuse an app-only tool to the model, but the spec does not require it: the server authorizes every call itself.",
  },
  "XSS or malicious 3rd-party script in View": {
    tests: {
      [BRIDGE]: [
        "is registered as an app-only tool of the app's View",
        "denies a write method on a route that is not a write route, without calling forward",
      ],
      [APP]: [
        "registers each tool action as an app-only tool named <app>__<prop>",
        "is off by default: no connectDomains and no domain, with or without a serverUrl",
      ],
      [ROUTES]: ["denies a path no route declares"],
    },
    outside:
      "The host enforces the View's CSP. Keeping the component's dependencies free of hostile code is the app developer's.",
  },
  "Exfiltration from View": {
    tests: {
      [APP]: [
        "is off by default: no connectDomains and no domain, with or without a serverUrl",
        "prints both hosts' exact origins once per process, to stderr",
      ],
      [BRIDGE]: ["returns the upstream status, body and allowlisted headers, and only a summary for the model"],
      [EDGES_E2E]: ["are refused without leaving the View"],
    },
    outside: "`ui/message`, `ui/open-link` and the CSP are host features: the host shows and enforces them.",
  },
  "Token passthrough / confused deputy": {
    tests: {
      [BRIDGE]: [
        "refuses ctx.send with the token in a header",
        "refuses ctx.fetch with the token in a header, the URL or a string body",
        "refuses a body ctx.fetch cannot read, rather than sending it unchecked",
        "refuses to send the MCP token inside a binary body",
      ],
      [BRIDGE_E2E]: [
        "loads the component's list with fetch, sending the server's credentials instead of the component's",
      ],
    },
    outside:
      "The guard sees the token as sent, not an encoded copy such as base64; the README forbids building credentials from it.",
  },
  "Cross-user mix-up": {
    tests: {
      [BRIDGE]: [
        "gives forward and allow the user that getUserId names, from the call's auth info",
        "refuses the call without calling forward when getUserId gives %s",
      ],
      [APP]: ["refuses the open tool and the actions without calling a handler when it gives %s"],
    },
    outside:
      "What `getUserId` returns is the server developer's: it must name a real user, never the token's `clientId`.",
  },
  "Path traversal / encoded slash / double decode": {
    tests: {
      [ROUTES]: ["denies a path with %s", "denies a param that is %s"],
      [UPSTREAM]: ["refuses the param %s, which would climb out of the route's path"],
    },
  },
  "Case / trailing-slash mismatch": {
    tests: { [ROUTES]: ["denies a path in %s"] },
  },
  "Query smuggling / parameter pollution": {
    tests: {
      [ROUTES]: ["denies a query key the route does not allow", "denies a repeated query key", "denies a path with %s"],
    },
  },
  SSRF: {
    tests: {
      [UPSTREAM]: [
        "refuses a pattern that reaches another origin",
        "refuses a pattern that leaves the base's path prefix",
        "refuses the base %s",
      ],
      [BRIDGE]: [
        "reaches a URL built by upstream()",
        "sends to the URL upstream() built, even if the URL object is changed afterwards",
        "follows no redirects, for ctx.fetch and ctx.send",
      ],
    },
    outside:
      "Egress proxies and private-IP blocks belong to the server's network. The library gives `upstream()`, not a firewall.",
  },
  "Header injection": {
    tests: {
      [BRIDGE]: [
        "hands forward the matched route, its params and query, and only allowlisted headers",
        "sends the route's method whatever forward asks for",
      ],
      [BRIDGE_E2E]: [
        "loads the component's list with fetch, sending the server's credentials instead of the component's",
      ],
    },
  },
  "Upstream secret leakage to View": {
    tests: {
      [BRIDGE]: [
        "returns the upstream status, body and allowlisted headers, and only a summary for the model",
        "never passes an upstream Location header to the View",
      ],
      [BRIDGE_E2E]: ["loads one order with XHR, showing only allowlisted response headers"],
    },
  },
  ReDoS: {
    tests: {
      [ROUTES]: [
        "runs on path-to-regexp 9.0.1 or later, which has no known ReDoS",
        "matches a long path made to backtrack in well under a second",
      ],
    },
  },
  "DoS / cost": {
    tests: {
      [BRIDGE]: [
        "accepts a request body at the cap and refuses one byte over, counting UTF-8 bytes",
        "fails as response_too_large over the cap, stops reading, and sends no part of the body",
        "aborts ctx.signal, and drops a response that arrives too late",
        "never reaches forward once %s has used up the time",
      ],
    },
    outside:
      "Rate and concurrency limits are the server developer's, in `allow`: an in-memory limiter is wrong on more than one instance (ADR 0006). Upstream 413 and 429 reach the component as statuses, not bridge errors (ADR 0010).",
  },
  "Sensitive logging": {
    tests: {
      [BRIDGE]: [
        "logs route id, method, status, latency and the hashed user, and nothing else",
        "redacts the token, path params, query values, headers, bodies and the user id",
      ],
    },
  },
  "Large results lost": {
    tests: {
      [BRIDGE]: [
        "caps the response at 96,000 bytes by default",
        "fails as response_too_large over the cap, stops reading, and sends no part of the body",
      ],
    },
  },
  "Direct-fetch CORS overreach": {
    tests: {
      [DIRECT]: ["matches the values Claude's and OpenAI's docs give for https://example.com/mcp"],
      [CONFIG]: ["rejects the direct origin %j: direct fetch takes exact https origins"],
    },
    outside:
      "The upstream's CORS rule is the server developer's: exact origins, no credentials. The View does not force credentials off (decided in #16).",
  },
  "Origin churn": {
    tests: {
      [DIRECT]: ["hashes the URL exactly as given, because the hosts do: a trailing slash is another origin"],
      [APP]: ["prints the URL as given, without adding the slash URL parsing would"],
    },
    outside: "A host changing how it derives the origin is caught by the release checklist (#20), not by tests.",
  },
  "Interception bypass": {
    tests: {
      [BRIDGE_E2E]: ["carries requests made with a fetch and XMLHttpRequest the component took hold of as it loaded"],
      [EDGES_E2E]: ["bridges relative URLs from fetch, XHR and Request"],
    },
    outside:
      "Workers, `<img>`, `<script>` and CSS `url()` cannot be intercepted; the host's CSP blocks them, and the README says so.",
  },
};

/** The first cell of each row of the research's threat-model table. */
function researchRows(): string[] {
  const doc = readFileSync("docs/research/bridge-auth-security.md", "utf8");
  const table = doc.split("## Consolidated threat model")[1]?.split("\n## ")[0] ?? "";
  return table
    .split("\n")
    .filter((line) => line.startsWith("| ") && !line.startsWith("| Threat |") && !line.startsWith("|---"))
    .map((line) => line.split("|")[1]?.trim() ?? "");
}

/** True for a file one of the two vitest configs runs, and so one `Checks / Required` runs. */
const runsInCi = (file: string) => /^(src\/.+|test\/[^/]+)\.test\.ts$/.test(file);

/** A modifier that keeps a test, or a whole describe, from running. Lint catches `.skip`; this catches the rest. */
const SWITCHED_OFF = /\b(?:it|test|describe)\s*\.\s*(?:skip|todo|skipIf|runIf)\b/;

/** The title as a test's first argument, as in `it("…"` or `it.each([…])("…"`, not a comment or another string. */
const asTitle = (title: string) => new RegExp(`\\(\\s*${JSON.stringify(title).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);

describe("the threat model", () => {
  it("maps every row of the research's table, and no other", () => {
    expect(Object.keys(THREAT_MODEL).sort()).toEqual(researchRows().sort());
  });

  it.each(Object.entries(THREAT_MODEL))("names tests that exist and run in CI for %s", (_, { tests }) => {
    expect(Object.keys(tests).length).toBeGreaterThan(0);
    for (const [file, titles] of Object.entries(tests)) {
      expect(runsInCi(file), file).toBe(true);
      const source = readFileSync(file, "utf8");
      // A switched-off test still holds its title, so a file the map names may switch none off.
      expect(source, `${file} switches a test off`).not.toMatch(SWITCHED_OFF);
      for (const title of titles) expect(source, `${file}: ${title}`).toMatch(asTitle(title));
    }
  });
});
