// toMcpApp(): describes an app. It only returns a definition and never touches the DOM,
// so the build can import an app config in Node to write the manifest (ADR 0004).
import type { ComponentType } from "react";

export type AppConfig<P, D> = {
  /** App name in snake_case. Also the open tool's name. */
  name: string;
  /** Tells the model when to open this View. */
  description: string;
  /** Turns the open tool's `data` into the component's props. */
  props: (data: D) => P;
};

// biome-ignore lint/suspicious/noExplicitAny: the defaults let any app's definition stand in for "some app".
export type AppDefinition<P = any, D = any> = {
  readonly [APP]: true;
  readonly component: ComponentType<P>;
  readonly config: AppConfig<P, D>;
};

const APP: unique symbol = Symbol.for("to-mcp-app.app") as never;
const APP_NAME = /^[a-z][a-z0-9_]*$/;

export function toMcpApp<P extends object, D = unknown>(
  component: ComponentType<P>,
  config: AppConfig<P, D>,
): AppDefinition<P, D> {
  if (!APP_NAME.test(config.name)) {
    throw new Error(`to-mcp-app: app name "${config.name}" must be snake_case, like "order_list".`);
  }
  if (!config.description?.trim()) {
    throw new Error(`to-mcp-app: app "${config.name}" needs a description; it tells the model when to open the View.`);
  }
  return { [APP]: true, component, config };
}

export function isAppDefinition(value: unknown): value is AppDefinition {
  return typeof value === "object" && value !== null && (value as Record<symbol, unknown>)[APP] === true;
}
