// The View's logic with no framework and no browser: the SDK's own AppBridge plays the host in memory.
import { App } from "@modelcontextprotocol/ext-apps";
import { AppBridge } from "@modelcontextprotocol/ext-apps/app-bridge";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { expect, it, vi } from "vitest";
import { z } from "zod";
import { type AppDefinition, defineApp } from "./app.contract.js";
import { createView } from "./view.client.js";

type Props = { notes: string[]; title?: string };
type Callbacks = Record<"onAdd" | "onTell" | "onAsk", (text: string) => Promise<void>>;

const notes = (config: { actionErrors?: false } = {}) =>
  defineApp("the component", {
    name: "notes",
    description: "Show notes.",
    theme: false, // the theme needs a document
    props: (data: Props) => {
      if (!data.notes) throw new Error("no notes");
      return data;
    },
    actions: {
      onAdd: { tool: { input: z.object({ text: z.string() }) }, args: (text: string) => ({ text }) },
      onTell: (text: string) => ({ context: text }),
      onAsk: (text: string) => ({ context: `about ${text}`, message: text }),
    },
    ...config,
  }) as AppDefinition;

async function open(app = notes()) {
  const sent: unknown[] = [];
  const host = new AppBridge(null, { name: "host", version: "0.0.0" }, { serverTools: {}, message: {} });
  host.oncalltool = async ({ name, arguments: args }) => {
    sent.push({ name, args });
    if (args?.text === "bad") return { isError: true, content: [{ type: "text", text: "not allowed" }] };
    return { content: [], structuredContent: { notes: ["a", args?.text] } };
  };
  host.onupdatemodelcontext = async (params) => {
    sent.push(params);
    return {};
  };
  host.onmessage = async (params) => {
    sent.push(params);
    return JSON.stringify(params).includes("refuse") ? { isError: true } : {};
  };
  const ready = new Promise<void>((resolve) => {
    host.oninitialized = () => resolve();
  });
  const [hostSide, viewSide] = InMemoryTransport.createLinkedPair();
  await host.connect(hostSide);
  const bridge = { connect: vi.fn() };
  const view = createView(app, {
    bridge,
    host: new App({ name: "notes", version: "0.0.0" }, {}, { autoResize: false }),
    transport: viewSide,
  });
  const changed = vi.fn();
  view.subscribe(changed);
  await ready;
  await vi.waitFor(() => expect(bridge.connect).toHaveBeenCalledOnce());

  const shown = () => {
    const state = view.state();
    if (state?.status !== "open") throw new Error(`not open: ${JSON.stringify(state)}`);
    return { ...state, props: state.props as Props & Callbacks };
  };
  const openTool = async (result: Parameters<typeof host.sendToolResult>[0]) => {
    changed.mockClear();
    await host.sendToolResult(result);
    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
  };
  return { view, host, sent, shown, openTool, changed, viewSide };
}

const DATA = { content: [], structuredContent: { notes: ["a"], title: "Mine" } };

it("shows nothing until the open tool answers, then the props and one callback per action", async () => {
  const { view, shown, openTool } = await open();
  expect(view.state()).toBeNull();
  await openTool(DATA);
  expect(shown().props).toEqual({
    notes: ["a"],
    title: "Mine",
    onAdd: expect.any(Function),
    onTell: expect.any(Function),
    onAsk: expect.any(Function),
  });
  expect(shown().host).toBeInstanceOf(App);
  expect(shown().actionAlert).toBeNull();
});

it("returns the same state until something changes, and the same callbacks after it did", async () => {
  const { view, shown, openTool } = await open();
  await openTool(DATA);
  const before = shown();
  expect(view.state()).toBe(view.state());
  await openTool({ content: [], structuredContent: { notes: ["b"] } });
  expect(shown().props.notes).toEqual(["b"]);
  expect(shown().props.onAdd).toBe(before.props.onAdd);
});

it("shows a refused open tool's text instead of the component, until the next good result", async () => {
  const { view, shown, openTool } = await open();
  await openTool({ isError: true, content: [{ type: "text", text: "Sign in first." }] });
  expect(view.state()).toEqual({ status: "alert", alert: "Sign in first." });
  await openTool({ isError: true, content: [] });
  expect(view.state()).toEqual({ status: "alert", alert: "The notes tool failed." });
  await openTool(DATA);
  expect(shown().props.notes).toEqual(["a"]);
});

it("says so when the app's props function throws", async () => {
  const { view, openTool } = await open();
  await openTool({ content: [], structuredContent: {} });
  expect(view.state()).toEqual({
    status: "alert",
    alert: "The notes app's props function failed on the open tool's data: no notes",
  });
});

it("merges a tool action's data into the props", async () => {
  const { shown, openTool, sent } = await open();
  await openTool(DATA);
  await shown().props.onAdd("b");
  expect(sent).toEqual([{ name: "notes__onAdd", args: { text: "b" } }]);
  expect(shown().props).toMatchObject({ notes: ["a", "b"], title: "Mine" });
});

it("sends a conversation action's context, then its message", async () => {
  const { shown, openTool, sent } = await open();
  await openTool(DATA);
  await shown().props.onTell("hello");
  await shown().props.onAsk("why");
  expect(sent).toEqual([
    { content: [{ type: "text", text: "hello" }] },
    { content: [{ type: "text", text: "about why" }] },
    { role: "user", content: [{ type: "text", text: "why" }] },
  ]);
});

it("rejects a refused action and shows an alert beside the component, until an action works", async () => {
  const { shown, openTool } = await open();
  await openTool(DATA);
  await expect(shown().props.onAdd("bad")).rejects.toMatchObject({ reason: "refused", message: "not allowed" });
  expect(shown()).toMatchObject({ actionAlert: "The onAdd action failed: not allowed", props: { notes: ["a"] } });
  await expect(shown().props.onAsk("refuse")).rejects.toMatchObject({ reason: "refused" });
  expect(shown().actionAlert).toBe("The onAsk action failed: the host refused the message");
  await shown().props.onTell("fine");
  expect(shown().actionAlert).toBeNull();
});

it("rejects an action as failed when no answer comes back", async () => {
  const { shown, openTool, viewSide } = await open();
  await openTool(DATA);
  viewSide.send = () => Promise.reject(new Error("the port is gone"));
  await expect(shown().props.onAdd("b")).rejects.toMatchObject({ reason: "failed", message: "the port is gone" });
  expect(shown().actionAlert).toBe("The onAdd action failed: the port is gone");
});

it("leaves the alert to the component with actionErrors: false, and still rejects", async () => {
  const { shown, openTool } = await open(notes({ actionErrors: false }));
  await openTool(DATA);
  await expect(shown().props.onAdd("bad")).rejects.toMatchObject({ reason: "refused" });
  expect(shown().actionAlert).toBeNull();
});

it("says so when it cannot connect to the host", async () => {
  const [, viewSide] = InMemoryTransport.createLinkedPair();
  viewSide.start = () => Promise.reject(new Error("no parent"));
  const view = createView(notes(), {
    host: new App({ name: "notes", version: "0.0.0" }, {}, { autoResize: false }),
    transport: viewSide,
  });
  await vi.waitFor(() =>
    expect(view.state()).toEqual({ status: "alert", alert: "Could not connect to the host: no parent" }),
  );
});
