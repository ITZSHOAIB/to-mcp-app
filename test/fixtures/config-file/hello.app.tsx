// @ts-expect-error: the alias exists only in this fixture's Vite config.
import { description } from "#lib/text";
import { toMcpApp } from "../../../src/index.js";

export default toMcpApp(() => <p>Hello</p>, { name: "hello", description, props: () => ({}) });
