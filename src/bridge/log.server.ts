// What the bridge logs about a call: five fields, built one by one so nothing else can ride along.
import { createHmac, randomBytes } from "node:crypto";
import type { BridgeErrorCode } from "./bridge.contract.js";

export type LogEntry = {
  /** The route as declared, never the path asked for. Missing when no route matched. */
  routeId?: string;
  /** Missing when the View sent something other than an HTTP method. */
  method?: string;
  /** The upstream status, or the bridge's own failure. */
  status: number | BridgeErrorCode;
  latencyMs: number;
  /** HMAC-SHA256 of the user id. Missing when no user was looked up. */
  userHash?: string;
};

export type OnLog = (entry: LogEntry) => unknown;

/** What the bridge knows about a finished call. */
export type FinishedCall = Omit<LogEntry, "userHash"> & { userId?: string };

const METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

// Per process, not per registerApps call: a server is often built for every request.
const processKey = randomBytes(32);

/** Reports finished calls to `onLog`. A logger that fails or hangs never touches the call. */
export function bridgeLog(onLog: OnLog | undefined, secret: string | undefined) {
  if (secret === "") throw new Error("to-mcp-app: logSecret is empty; give it a value or leave it out.");
  const key = secret ?? processKey;
  return ({ routeId, method, status, latencyMs, userId }: FinishedCall) => {
    if (!onLog) return;
    const entry: LogEntry = {
      ...(routeId === undefined ? {} : { routeId }),
      ...(method !== undefined && METHODS.has(method) ? { method } : {}),
      status,
      latencyMs,
      ...(userId === undefined ? {} : { userHash: createHmac("sha256", key).update(userId).digest("hex") }),
    };
    try {
      Promise.resolve(onLog(entry)).catch(() => {});
    } catch {}
  };
}
