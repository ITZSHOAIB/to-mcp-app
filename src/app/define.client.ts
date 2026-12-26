// toMcpApp(): defineApp() with React's types. It only returns a definition, so the build can import it in Node.
import type { ComponentType, ReactNode } from "react";
import type { input as ZodInput, ZodObject } from "zod";
import {
  type CallbackProps,
  defineApp,
  type AppConfig as SharedConfig,
  type AppDefinition as SharedDefinition,
} from "./app.contract.js";

type Wrapper = ComponentType<{ children: ReactNode }>;

export type AppConfig<P, D, A extends string = string, I extends ZodObject = ZodObject> = SharedConfig<
  P,
  D,
  A,
  I,
  Wrapper
>;

// biome-ignore lint/suspicious/noExplicitAny: the defaults let any app's definition stand in for "some app".
export type AppDefinition<P = any, D = any, Input = Record<string, unknown>> = SharedDefinition<
  P,
  D,
  Input,
  ComponentType<P>,
  Wrapper
>;

export function toMcpApp<
  P extends object,
  D = unknown,
  A extends CallbackProps<P> = never,
  I extends ZodObject = ZodObject,
>(component: ComponentType<P>, config: AppConfig<P, D, A, I>): AppDefinition<P, D, ZodInput<I>> {
  return defineApp(component, config);
}
