// A shadcn-style component: it needs a provider and paints with shadcn variables.
import "./price.css";
import { useCurrency } from "./providers.js";

export function Price({ amount }: { amount: number }) {
  return (
    <p className="price">
      {amount} {useCurrency()}
    </p>
  );
}
