// What the app declares at its root, declared once for every View. The router is a memory router:
// a View has no address bar.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { MemoryRouter } from "react-router";
import { useHost } from "to-mcp-app";
import { Button } from "@/components/ui/button";
import { CurrencyProvider } from "@/lib/currency";
import "../index.css";

// One retry, so a failure is on screen in seconds.
const queries = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

// In a host that offers it, a button that fills the screen with the View and back. The page stays as it was.
function FullScreen() {
  const host = useHost();
  const [context, setContext] = useState(() => host?.getHostContext());

  useEffect(() => {
    if (!host) return;
    const update = () => setContext(host.getHostContext());
    host.addEventListener("hostcontextchanged", update);
    return () => host.removeEventListener("hostcontextchanged", update);
  }, [host]);

  if (!host || !context?.availableDisplayModes?.includes("fullscreen")) return null;
  const full = context.displayMode === "fullscreen";
  return (
    <div className="mx-auto flex w-full max-w-lg justify-end pb-1">
      <Button
        variant="outline"
        size="sm"
        onClick={() => void host.requestDisplayMode({ mode: full ? "inline" : "fullscreen" })}
      >
        {full ? "Exit full screen" : "Full screen"}
      </Button>
    </div>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queries}>
      <MemoryRouter>
        <CurrencyProvider code="EUR">
          <FullScreen />
          {children}
        </CurrencyProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}
