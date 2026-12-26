// What toMcpApp() promises a React user's types. Checked by `typecheck`.
import type { ComponentType, ReactNode } from "react";
import { expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import { type AppConfig, type AppDefinition, toMcpApp } from "../index.js";
import type { OpenArgs } from "../server.js";

type Props = { notes: string[]; onAdd: (text: string) => void };
const Notes = (_: Props) => null;
const Providers = ({ children }: { children: ReactNode }) => children;

const app = toMcpApp(Notes, {
  name: "notes",
  description: "Show notes.",
  input: z.object({ folder: z.string() }),
  props: (data: { notes: string[] }) => ({ notes: data.notes }),
  actions: { onAdd: { tool: { input: z.object({ text: z.string() }) }, args: (text: string) => ({ text }) } },
  wrapper: Providers,
});

it("infers the props, the open tool's data and its arguments", () => {
  expect(app.component).toBe(Notes);
  expectTypeOf(app).toEqualTypeOf<AppDefinition<Props, { notes: string[] }, { folder: string }>>();
  expectTypeOf(app.component).toEqualTypeOf<ComponentType<Props>>();
  expectTypeOf<OpenArgs<typeof app>>().toEqualTypeOf<{ folder: string }>();
});

it("takes a React component as the wrapper", () => {
  expectTypeOf<AppConfig<Props, unknown>["wrapper"]>().toEqualTypeOf<
    ComponentType<{ children: ReactNode }> | undefined
  >();
  const config = { name: "notes", description: "Show notes.", props: () => ({ notes: [], onAdd: () => {} }) };
  // @ts-expect-error a wrapper is a component, not an element or a name
  toMcpApp(Notes, { ...config, wrapper: "div" });
});

it("rejects a component that is not React's, and props that do not fit it", () => {
  const config = { name: "notes", description: "Show notes." };
  // @ts-expect-error a component is a function or a class
  toMcpApp("Notes", { ...config, props: () => ({}) });
  // @ts-expect-error `notes` is missing
  toMcpApp(Notes, { ...config, props: () => ({ onAdd: () => {} }) });
});
