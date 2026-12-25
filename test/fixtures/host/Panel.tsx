// A component that reaches the host through useHost(); in its own app, with no host, it still renders.
import { useEffect, useState } from "react";
import { useHost } from "../../../src/index.js";

export function Panel({ title }: { title: string }) {
  const host = useHost();
  const [context, setContext] = useState(() => host?.getHostContext());

  useEffect(() => {
    if (!host) return;
    const update = () => setContext(host.getHostContext());
    host.addEventListener("hostcontextchanged", update);
    return () => host.removeEventListener("hostcontextchanged", update);
  }, [host]);

  return (
    <section>
      <h1>{title}</h1>
      <output>
        {[context?.theme, context?.locale, context?.displayMode, context?.safeAreaInsets?.top].join(" ")}
      </output>
      <button type="button" onClick={() => void host?.requestDisplayMode({ mode: "fullscreen" })}>
        Full screen
      </button>
      <button type="button" onClick={() => void host?.openLink({ url: "https://example.com/docs" })}>
        Docs
      </button>
      <button
        type="button"
        onClick={() =>
          void host?.downloadFile({
            contents: [{ type: "resource", resource: { uri: "file:///a.txt", mimeType: "text/plain", text: "A" } }],
          })
        }
      >
        Download
      </button>
    </section>
  );
}
