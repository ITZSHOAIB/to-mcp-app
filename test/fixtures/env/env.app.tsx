import { toMcpApp } from "../../../src/index.js";
import { Env } from "./Env.js";

export default toMcpApp(Env, { name: "env", description: "Show the API name.", props: () => ({}) });
