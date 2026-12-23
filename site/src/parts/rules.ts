import type { BridgeRoute } from "../../../src/bridge/bridge.contract.js";
import { compileRoutes, matchRoute } from "../../../src/bridge/routes.server.js";

/** One thing the component may be allowed to do, with a request that needs it. */
export type Permission = { id: string; name: string; off: string; rule: BridgeRoute; method: string; path: string };

/** The library's own matcher decides, not a copy of its rules. */
export const reaches = (allowed: Permission[], { method, path }: Permission) =>
  !!matchRoute(
    compileRoutes(
      "orders",
      allowed.map(({ rule }) => rule),
    ),
    { method, path, query: [] },
  );
