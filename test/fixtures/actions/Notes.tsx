// A plain component that knows nothing about MCP.
export function Notes({ notes, onAdd }: { notes: string[]; onAdd: (text: string) => void }) {
  return (
    <section>
      <ul>
        {notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
      <button type="button" onClick={() => onAdd("Call back")}>
        Add note
      </button>
    </section>
  );
}
