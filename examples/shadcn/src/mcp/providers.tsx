// What the app declares at its root, declared once for every View. The router is a memory router:
// a View has no address bar.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { CurrencyProvider } from "@/lib/currency";
import "../index.css";

const queries = new QueryClient();

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queries}>
      <MemoryRouter>
        <CurrencyProvider code="EUR">{children}</CurrencyProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}
