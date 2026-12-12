// mountApp(): runs an app definition as a View. The build's generated entry calls it;
// app configs never do.
import { useApp } from "@modelcontextprotocol/ext-apps/react";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import type { AppDefinition } from "./app.contract.js";

export function mountApp(app: AppDefinition) {
  const root = document.getElementById("root") ?? document.body.appendChild(document.createElement("div"));
  createRoot(root).render(<View app={app} />);
}

function View({ app: { component: Component, config } }: { app: AppDefinition }) {
  const [props, setProps] = useState<object | null>(null);
  const { app: host, error } = useApp({
    appInfo: { name: config.name, version: "0.0.0" },
    capabilities: {},
    onAppCreated: (created) => {
      created.ontoolresult = (result) => setProps(config.props(result.structuredContent ?? {}));
    },
  });

  if (error) return <p role="alert">Could not connect to the host: {error.message}</p>;
  if (!host || !props) return null;
  return <Component {...props} />;
}
