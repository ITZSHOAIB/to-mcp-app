// The bridge's caps and time budget. Over one is an explicit error, never a cut-off body.

export type Limits = {
  /** The largest request body, in UTF-8 bytes. */
  requestBytes: number;
  /** The largest upstream response body, in bytes. */
  responseBytes: number;
  /** How long one bridged call may take, hooks and body included. */
  timeoutMs: number;
};

const DEFAULTS: Limits = { requestBytes: 1_000_000, responseBytes: 96_000, timeoutMs: 20_000 };
const MAX_TIMER_MS = 2_147_483_647; // Node fires a longer timer at once.

/** The limits of a server, checked at startup so a bad value cannot switch a cap off. */
export function resolveLimits(limits: Partial<Limits> = {}): Limits {
  const resolved = {
    requestBytes: limits.requestBytes ?? DEFAULTS.requestBytes,
    responseBytes: limits.responseBytes ?? DEFAULTS.responseBytes,
    timeoutMs: limits.timeoutMs ?? DEFAULTS.timeoutMs,
  };
  for (const [name, value] of Object.entries(resolved)) {
    if (!Number.isInteger(value) || value <= 0 || (name === "timeoutMs" && value > MAX_TIMER_MS)) {
      const range = name === "timeoutMs" ? ` up to ${MAX_TIMER_MS}` : "";
      throw new Error(`to-mcp-app: limits.${name} must be a positive integer${range}, not ${value}.`);
    }
  }
  return resolved;
}

/** Runs `work`, giving up when `signal` aborts, whether or not `work` watches the signal. */
export function within<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    work()
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", abort));
  });
}

/** Lets go of a body nobody will read. */
export function discard(response: Response) {
  response.body?.cancel().catch(() => {});
}

/** A response body as text, or `undefined` once it passes `maxBytes`: the rest is left unread. */
export async function readCapped(response: Response, maxBytes: number, signal: AbortSignal) {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const cancel = () => {
    reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", cancel, { once: true });
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      bytes += chunk.value.byteLength;
      if (bytes > maxBytes) {
        cancel();
        return undefined;
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    signal.removeEventListener("abort", cancel);
  }
  signal.throwIfAborted(); // a cancelled read ends like a complete one
  return text + decoder.decode();
}
