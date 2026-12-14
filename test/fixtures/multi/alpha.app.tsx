import { toMcpApp } from "../../../src/index.js";

function A({ n }: { n: string }) {
  return <p>{n}</p>;
}

export default toMcpApp(A, {
  name: "alpha",
  description: "The alpha app.",
  props: (data: { n: string }) => ({ n: data.n }),
});
