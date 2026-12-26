import { describe, expect, it } from "vitest";
import { z } from "zod";
import { isAppDefinition, isToolAction } from "./app.contract.js";
import { toMcpApp } from "./define.client.js";

const Note = (_: { onAdd: (text: string) => void }) => null;
const NotesList = (_: { notes: string[]; onAdd: (text: string) => void }) => null;
const Greeting = (props: { name: string }) => props.name;

describe("toMcpApp", () => {
  it("returns an app definition without touching the DOM", () => {
    const app = toMcpApp(Greeting, {
      name: "greeting",
      description: "Greet the user.",
      props: (data: { name: string }) => ({ name: data.name }),
    });
    expect(isAppDefinition(app)).toBe(true);
    expect(app.component).toBe(Greeting);
    expect(app.config.name).toBe("greeting");
  });

  it.each(["Greeting", "greet-user", "1st", ""])("rejects the app name %j", (name) => {
    expect(() => toMcpApp(Greeting, { name, description: "x", props: () => ({ name: "" }) })).toThrow(/snake_case/);
  });

  it.each([[[]], [["inline", "window"]], ["fullscreen"]])("rejects the display modes %j", (displayModes) => {
    const config = { name: "greeting", description: "x", props: () => ({ name: "" }), displayModes };
    expect(() => toMcpApp(Greeting, config as never)).toThrow(/displayModes/);
  });

  it("requires a description, because it tells the model when to open the View", () => {
    expect(() => toMcpApp(Greeting, { name: "greeting", description: " ", props: () => ({ name: "" }) })).toThrow(
      /description/,
    );
  });

  it.each([
    "http://cdn.example.com",
    "https://*.example.com",
    "https://cdn.example.com/",
    "https://cdn.example.com/files",
    "https://user@cdn.example.com",
    "cdn.example.com",
  ])("rejects the direct origin %j: direct fetch takes exact https origins", (origin) => {
    expect(() =>
      toMcpApp(Greeting, {
        name: "greeting",
        description: "Greet the user.",
        props: () => ({ name: "" }),
        network: { direct: [origin] },
      }),
    ).toThrow(/https origin/);
  });

  it("accepts direct origins without routes", () => {
    const app = toMcpApp(Greeting, {
      name: "greeting",
      description: "Greet the user.",
      props: () => ({ name: "" }),
      network: { direct: ["https://cdn.example.com", "https://cdn.example.com:8443"] },
    });
    expect(app.config.network?.direct).toHaveLength(2);
  });

  it("does not mistake other values for an app definition", () => {
    expect(isAppDefinition({ component: Greeting, config: {} })).toBe(false);
    expect(isAppDefinition(undefined)).toBe(false);
  });

  it("keeps tool actions on the definition", () => {
    const app = toMcpApp(Note, {
      name: "notes",
      description: "Show notes.",
      props: () => ({}),
      actions: { onAdd: { tool: { input: z.object({ text: z.string() }) }, args: (text: string) => ({ text }) } },
    });
    const onAdd = app.config.actions?.onAdd;
    expect(isToolAction(onAdd) && onAdd.args("hi")).toEqual({ text: "hi" });
  });

  it("keeps message and context actions on the definition", () => {
    const app = toMcpApp(Note, {
      name: "notes",
      description: "Show notes.",
      props: () => ({}),
      actions: { onAdd: (text: string) => ({ context: `The user is adding "${text}".`, message: `Add "${text}".` }) },
    });
    const onAdd = app.config.actions?.onAdd;
    expect(typeof onAdd === "function" && onAdd("hi")).toEqual({
      context: 'The user is adding "hi".',
      message: 'Add "hi".',
    });
  });

  it("rejects an action that is neither a tool action nor a function", () => {
    expect(() =>
      toMcpApp(Note, {
        name: "notes",
        description: "Show notes.",
        props: () => ({}) as never,
        actions: { onAdd: { message: "Add it." } } as never,
      }),
    ).toThrow(/onAdd.*tool.*function/);
  });

  it("rejects, at compile time, a message or context action that sends nothing", () => {
    toMcpApp(Note, {
      name: "notes",
      description: "Show notes.",
      props: () => ({}),
      // @ts-expect-error it must return a message, a context or both
      actions: { onAdd: () => ({}) },
    });
  });

  it("rejects, at compile time, an action on a prop that is not a callback", () => {
    toMcpApp(NotesList, {
      name: "notes",
      description: "Show notes.",
      props: () => ({ notes: [] }),
      // @ts-expect-error `notes` is data, not a callback
      actions: { notes: { tool: { input: z.object({}) }, args: () => ({}) } },
    });
  });

  it("rejects, at compile time, an input schema that is not an object", () => {
    toMcpApp(NotesList, {
      name: "notes",
      description: "Show notes.",
      props: () => ({ notes: [] }),
      // @ts-expect-error a tool takes named arguments, so its input is an object schema
      actions: { onAdd: { tool: { input: z.string() }, args: (text: string) => ({ text }) } },
    });
  });

  it.each(["on-add", "1add", "add note"])("rejects the action name %j, which cannot be part of a tool name", (prop) => {
    expect(() =>
      toMcpApp(Note, {
        name: "notes",
        description: "Show notes.",
        props: () => ({}) as never,
        actions: { [prop]: { tool: { input: z.object({}) }, args: () => ({}) } } as never,
      }),
    ).toThrow(/action/);
  });
});
