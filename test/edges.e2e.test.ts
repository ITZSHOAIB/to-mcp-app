// The bridge's edge cases, from inside a View: statuses without a body, binary bodies, aborts, other origins,
// and hosts that load the View as srcdoc.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { FrameLocator, Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Forward } from "../src/server.js";
import { type Host, openApp, startHost } from "./e2e/harness.js";

/** Every byte value, so any text decoding on the way shows up. */
const BYTES = Array.from({ length: 256 }, (_, i) => i);

let host: Host;
let upstream: Server;
let base: string;
const seen: { method?: string; url?: string; type?: string; body: Buffer }[] = [];
let dropped = 0;

beforeAll(async () => {
  host = await startHost();
  upstream = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    seen.push({ method: req.method, url: req.url, type: req.headers["content-type"], body });
    if (req.url === "/api/files/slow") return void res.on("close", () => dropped++);
    if (req.method === "DELETE") return void res.writeHead(204).end();
    if (req.method === "POST") return void res.writeHead(200, { "content-type": "application/octet-stream" }).end(body);
    if (req.headers["if-none-match"] === '"v1"') return void res.writeHead(304, { etag: '"v1"' }).end();
    res.writeHead(200, { "content-type": "application/x-test", etag: '"v1"' }).end(Buffer.from(BYTES));
  });
  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await host?.close();
  upstream?.closeAllConnections();
  await new Promise((resolve) => upstream?.close(resolve));
});

const forward: Forward = (_req, ctx) => ctx.send(base);

async function openFiles(srcdoc = false) {
  seen.length = 0;
  dropped = 0;
  const { page, view } = await openApp(host, "edges", "files", { heading: "Files" }, {}, forward, { srcdoc });
  await view.getByRole("heading").waitFor({ timeout: 10_000 });
  return { page, view };
}

/** Runs `code` in the View, where fetch and XMLHttpRequest are the bridged ones. */
const inView = <T>(view: FrameLocator, code: () => Promise<T>) => view.locator("body").evaluate(code);

/** Collects what the View reports as broken: uncaught errors and console errors. */
function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

describe("statuses without a body", () => {
  it("gives a 204, a 304 and a HEAD to fetch as responses with nothing in them", async () => {
    const { view } = await openFiles();
    const results = await inView(view, async () => {
      const read = async (path: string, init?: RequestInit) => {
        const response = await fetch(path, init);
        return { status: response.status, etag: response.headers.get("etag"), text: await response.text() };
      };
      return {
        deleted: await read("/api/files/1", { method: "DELETE" }),
        unchanged: await read("/api/files/1", { headers: { "if-none-match": '"v1"' } }),
        head: await read("/api/files/1", { method: "HEAD" }),
      };
    });
    expect(results).toEqual({
      deleted: { status: 204, etag: null, text: "" },
      unchanged: { status: 304, etag: '"v1"', text: "" },
      head: { status: 200, etag: '"v1"', text: "" },
    });
    expect(seen.map((request) => request.method)).toEqual(["DELETE", "GET", "HEAD"]);
  });

  it("gives them to XHR too", async () => {
    const { view } = await openFiles();
    const statuses = await inView(view, async () => {
      const send = (method: string) =>
        new Promise<string>((resolve) => {
          const xhr = new XMLHttpRequest();
          xhr.open(method, "/api/files/1");
          xhr.onload = () => resolve(`${xhr.status}:${xhr.responseText}`);
          xhr.onerror = () => resolve("error");
          xhr.send();
        });
      return [await send("DELETE"), await send("HEAD")];
    });
    expect(statuses).toEqual(["204:", "200:"]);
  });
});

describe("binary bodies", () => {
  it("reaches the component byte for byte: fetch, XHR arraybuffer and XHR blob", async () => {
    const { view } = await openFiles();
    const results = await inView(view, async () => {
      const bytes = async (data: ArrayBuffer | Blob) => [...new Uint8Array(await new Response(data).arrayBuffer())];
      const get = (responseType: "arraybuffer" | "blob") =>
        new Promise<ProgressEvent<XMLHttpRequest> & { xhr: XMLHttpRequest }>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("GET", "/api/files/1");
          xhr.responseType = responseType;
          xhr.onload = (event) => resolve(Object.assign(event as ProgressEvent<XMLHttpRequest>, { xhr }));
          xhr.onerror = reject;
          xhr.send();
        });
      const blob = await get("blob");
      return {
        fetched: await bytes(await (await fetch("/api/files/1")).arrayBuffer()),
        buffer: await bytes((await get("arraybuffer")).xhr.response),
        blob: await bytes(blob.xhr.response),
        fromEvent: await bytes((blob.target as XMLHttpRequest).response),
        type: (blob.xhr.response as Blob).type,
      };
    });
    expect(results).toEqual({
      fetched: BYTES,
      buffer: BYTES,
      blob: BYTES,
      fromEvent: BYTES,
      type: "application/x-test",
    });
  });

  it("reaches the API byte for byte: fetch, XHR and a multipart upload", async () => {
    const { view } = await openFiles();
    const echoed = await inView(view, async () => {
      const file = new Blob([Uint8Array.from({ length: 256 }, (_, i) => i)]);
      const post = await fetch("/api/files", { method: "POST", body: file });
      await new Promise((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/files");
        xhr.onload = resolve;
        xhr.send(file);
      });
      const form = new FormData();
      form.append("file", file, "all.bin");
      await fetch("/api/files", { method: "POST", body: form });
      return [...new Uint8Array(await post.arrayBuffer())];
    });
    expect(echoed).toEqual(BYTES);
    expect([...(seen[0]?.body ?? [])]).toEqual(BYTES);
    expect([...(seen[1]?.body ?? [])]).toEqual(BYTES);
    expect(seen[2]?.type).toMatch(/^multipart\/form-data; boundary=/);
    expect(seen[2]?.body.includes(Buffer.from(BYTES))).toBe(true);
  });
});

describe("abort", () => {
  it("rejects a fetch with AbortError and cancels the call all the way to the API", async () => {
    const { page, view } = await openFiles();
    const errors = errorsOf(page);
    await view.locator("body").evaluate(() => {
      const cancel = new AbortController();
      Object.assign(window, {
        cancel,
        outcome: fetch("/api/files/slow", { signal: cancel.signal }).then(
          () => "answered",
          (error: Error) => error.name,
        ),
      });
    });
    await expect.poll(() => seen.length, { timeout: 10_000 }).toBe(1);
    const outcome = await inView(view, async () => {
      const state = window as unknown as { cancel: AbortController; outcome: Promise<string> };
      state.cancel.abort();
      return state.outcome;
    });
    expect(outcome).toBe("AbortError");
    await expect.poll(() => dropped, { timeout: 10_000 }).toBe(1);
    expect(errors).toEqual([]);
  });

  it("aborts an XHR and cancels its call", async () => {
    const { page, view } = await openFiles();
    const errors = errorsOf(page);
    await view.locator("body").evaluate(() => {
      const xhr = new XMLHttpRequest();
      xhr.open("GET", "/api/files/slow");
      Object.assign(window, { xhr, outcome: new Promise((resolve) => (xhr.onabort = () => resolve("abort"))) });
      xhr.send();
    });
    await expect.poll(() => seen.length, { timeout: 10_000 }).toBe(1);
    const outcome = await inView(view, async () => {
      const state = window as unknown as { xhr: XMLHttpRequest; outcome: Promise<string> };
      state.xhr.abort();
      return state.outcome;
    });
    expect(outcome).toBe("abort");
    await expect.poll(() => dropped, { timeout: 10_000 }).toBe(1);
    expect(errors).toEqual([]);
  });

  it("never sends a request aborted before it left", async () => {
    const { view } = await openFiles();
    const outcome = await inView(view, async () => {
      const cancel = new AbortController();
      const request = fetch("/api/files/1", { signal: cancel.signal }).catch((error: Error) => error.name);
      cancel.abort();
      const name = await request;
      await (await fetch("/api/files/2")).arrayBuffer();
      return name;
    });
    expect(outcome).toBe("AbortError");
    expect(seen.map((request) => request.url)).toEqual(["/api/files/2"]);
  });
});

describe("other origins", () => {
  it("are refused without leaving the View", async () => {
    const { view } = await openFiles();
    const outcome = await view.locator("body").evaluate(async (_, url) => {
      const xhr = await new Promise<string>((resolve) => {
        const request = new XMLHttpRequest();
        request.open("GET", url);
        request.onload = () => resolve("load");
        request.onerror = () => resolve("error");
        request.send();
      });
      return { xhr, fetched: await fetch(url).then(() => "answered", String) };
    }, `${base}/api/files/1`);
    expect(outcome).toEqual({ xhr: "error", fetched: "TypeError: Failed to fetch" });
    expect(seen).toEqual([]);
  });

  it("do not include data: and blob: URLs", async () => {
    const { view } = await openFiles();
    const texts = await inView(view, async () => [
      await (await fetch("data:text/plain,inline")).text(),
      await (await fetch(URL.createObjectURL(new Blob(["made here"])))).text(),
    ]);
    expect(texts).toEqual(["inline", "made here"]);
    expect(seen).toEqual([]);
  });
});

describe("direct fetch", () => {
  it("lets fetch and XHR reach a network.direct origin, in an app that also has bridge routes", async () => {
    const { page, view } = await openFiles();
    const direct: string[] = [];
    // Stands in for the CDN; the View must reach it over the network, not through the bridge tool.
    await page.route("https://*.test/**", (route) => {
      direct.push(route.request().url());
      return route.fulfill({ body: "from the cdn", headers: { "access-control-allow-origin": "*" } });
    });
    const outcome = await inView(view, async () => {
      const xhr = await new Promise<string>((resolve) => {
        const request = new XMLHttpRequest();
        request.open("GET", "https://cdn.test/logo.txt");
        request.onload = () => resolve(request.responseText);
        request.onerror = () => resolve("error");
        request.send();
      });
      return {
        fetched: await (await fetch("https://cdn.test/data.txt")).text(),
        xhr,
        unlisted: await fetch("https://other.test/data.txt").then(() => "answered", String),
      };
    });
    expect(outcome).toEqual({ fetched: "from the cdn", xhr: "from the cdn", unlisted: "TypeError: Failed to fetch" });
    expect(direct.sort()).toEqual(["https://cdn.test/data.txt", "https://cdn.test/logo.txt"]);
    expect(seen).toEqual([]);
  });
});

describe("a View loaded as srcdoc", () => {
  it("bridges relative URLs from fetch, XHR and Request", async () => {
    const { view } = await openFiles(true);
    const statuses = await inView(view, async () => [
      location.href,
      (await fetch("/api/files/1")).status,
      (await fetch("api/files/2")).status,
      (await fetch(new Request("/api/files/3"))).status,
      (await fetch(new Request("api/files/5"))).status,
      await new Promise<number>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", "/api/files/4");
        xhr.onload = () => resolve(xhr.status);
        xhr.onerror = reject;
        xhr.send();
      }),
    ]);
    expect(statuses).toEqual(["about:srcdoc", 200, 200, 200, 200, 200]);
    expect(seen.map((request) => request.url)).toEqual([1, 2, 3, 5, 4].map((id) => `/api/files/${id}`));
  });
});
