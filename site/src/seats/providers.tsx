// What the app declares at its root, declared once for the View.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import "./theme.css";

const queries = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

export function Providers({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queries}>{children}</QueryClientProvider>;
}
