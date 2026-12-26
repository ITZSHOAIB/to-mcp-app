// mountApp(): renders a View with React. The build's generated entry calls it; app configs never do.
import { type ComponentType, Fragment, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import type { Bridge } from "../bridge/bridge.client.js";
import type { AppDefinition } from "./define.client.js";
import { HostContext } from "./host.client.js";
import { createView, type View } from "./view.client.js";

/** `bridge` comes from the entry of an app with routes, installed there before the app's modules loaded. */
export function mountApp(app: AppDefinition, bridge?: Bridge) {
  const root = document.getElementById("root") ?? document.body.appendChild(document.createElement("div"));
  createRoot(root).render(<ReactView app={app} view={createView(app, { bridge })} />);
}

function ReactView({ app: { component, config }, view }: { app: AppDefinition; view: View }) {
  const state = useSyncExternalStore(view.subscribe, view.state);
  if (!state) return null;
  if (state.status === "alert") return <p role="alert">{state.alert}</p>;
  const Component: ComponentType<object> = component;
  const Wrapper = config.wrapper ?? Fragment;
  return (
    <>
      {state.actionAlert && <p role="alert">{state.actionAlert}</p>}
      <HostContext.Provider value={state.host}>
        <Wrapper>
          <Component {...state.props} />
        </Wrapper>
      </HostContext.Provider>
    </>
  );
}
