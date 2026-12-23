// A small drawing of the orders screen for the explanations. The hero runs the real component.
type Props = {
  refunded?: boolean;
  onRefund?: () => void;
  empty?: boolean;
  plain?: boolean;
  children?: React.ReactNode;
};
export function OrderCard({ refunded, onRefund, empty, plain, children }: Props) {
  return (
    <div className="card" data-empty={empty || undefined} data-plain={plain || undefined}>
      <p className="card-item">
        <b>{empty ? "" : "Keyboard"}</b>
        <span>{empty ? "" : "Order A-100"}</span>
      </p>
      <p className="card-total">
        <b>{empty ? "" : "€42.00"}</b>
        <span key={String(refunded)} className={refunded ? "fresh" : undefined}>
          {empty ? "" : refunded ? "Refunded" : "Paid"}
        </span>
      </p>
      {children ?? (
        <button type="button" onClick={onRefund} disabled={refunded}>
          {refunded ? "Refunded" : "Refund order"}
        </button>
      )}
    </div>
  );
}
