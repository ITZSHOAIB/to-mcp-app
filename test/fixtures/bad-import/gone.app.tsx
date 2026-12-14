import { toMcpApp } from "../../../src/index.js";
// @ts-expect-error the module does not exist, which is the point of this fixture
import { nothing } from "./does-not-exist.js";

export default toMcpApp(() => null, { name: "gone", description: "x", props: () => ({ nothing }) });
