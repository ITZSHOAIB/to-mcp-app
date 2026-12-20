// What the app declares at its root, declared once for every View. The router is a memory router:
// a View has no address bar.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { CurrencyProvider } from "@/lib/currency";
import "../index.css";

// One retry, so a failure is on screen in seconds.
const queries = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queries}>
      <MemoryRouter>
        <CurrencyProvider code="EUR">{children}</CurrencyProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}
