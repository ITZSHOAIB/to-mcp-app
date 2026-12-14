// The app's providers, declared once and reused by each app's wrapper.
import { createContext, type ReactNode, useContext } from "react";

const Currency = createContext<string | null>(null);

export function useCurrency() {
  const code = useContext(Currency);
  if (!code) throw new Error("useCurrency() needs <Providers>");
  return code;
}

export function Providers({ children }: { children: ReactNode }) {
  return <Currency.Provider value="EUR">{children}</Currency.Provider>;
}
