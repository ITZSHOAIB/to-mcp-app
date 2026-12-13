import { describe, expect, it } from "vitest";
import { isAppDefinition, toMcpApp } from "./app.contract.js";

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

  it("requires a description, because it tells the model when to open the View", () => {
    expect(() => toMcpApp(Greeting, { name: "greeting", description: " ", props: () => ({ name: "" }) })).toThrow(
      /description/,
    );
  });

  it("does not mistake other values for an app definition", () => {
    expect(isAppDefinition({ component: Greeting, config: {} })).toBe(false);
    expect(isAppDefinition(undefined)).toBe(false);
  });
});
