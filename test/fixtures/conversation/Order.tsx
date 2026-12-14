// A plain component that knows nothing about MCP.
type Props = { id: string; onAsk: (id: string) => void; onShow: (id: string) => void; onSay: (id: string) => void };

export function Order({ id, onAsk, onShow, onSay }: Props) {
  return (
    <section>
      <h1>Order {id}</h1>
      <button type="button" onClick={() => onAsk(id)}>
        Ask about it
      </button>
      <button type="button" onClick={() => onShow(id)}>
        Show it
      </button>
      <button type="button" onClick={() => onSay(id)}>
        Say it
      </button>
    </section>
  );
}
