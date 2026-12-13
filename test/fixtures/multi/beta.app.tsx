import { toMcpApp } from "../../../src/index.js";

function B({ n }: { n: string }) {
  return <p>{n}</p>;
}

export default toMcpApp(B, {
  name: "beta",
  description: "The beta app.",
  props: (data: { n: string }) => ({ n: data.n }),
});
