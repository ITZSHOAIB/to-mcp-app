// A plain component that knows nothing about MCP.
import "./greeting.css";

export function Greeting({ name }: { name: string }) {
  return <h1 className="greeting-title">Hello, {name}</h1>;
}
