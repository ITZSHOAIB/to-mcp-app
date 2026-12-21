// The app's own context, the kind that usually lives at the root of a site.
import { createContext, type ReactNode, useContext } from "react";

const Currency = createContext<Intl.NumberFormat | null>(null);

export function CurrencyProvider({ code, children }: { code: string; children: ReactNode }) {
  const format = new Intl.NumberFormat("en-IE", { style: "currency", currency: code });
  return <Currency.Provider value={format}>{children}</Currency.Provider>;
}

export function useMoney() {
  const format = useContext(Currency);
  if (!format) throw new Error("useMoney() needs <CurrencyProvider>");
  return (amount: number) => format.format(amount);
}
