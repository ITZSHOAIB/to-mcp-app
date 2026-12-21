// What the template's main.tsx sets up around the app, minus its 401/403 redirect to /login
// (a View must not navigate away) and its ThemeProvider (to-mcp-app maps the host's theme).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { client } from "@/client/client.gen";
import { Toaster } from "@/components/ui/sonner";
import "../index.css";

client.setConfig({ baseURL: "" });

const queries = new QueryClient();

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queries}>
      {children}
      <Toaster richColors closeButton />
    </QueryClientProvider>
  );
}
