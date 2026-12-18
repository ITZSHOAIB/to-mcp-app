// A component with nothing to show but its heading: the edge-case tests make their requests in its View,
// with the same patched fetch and XMLHttpRequest its own code would use.
export function Files({ heading }: { heading: string }) {
  return <h1>{heading}</h1>;
}
