// The pieces every simulated chat on the page shares, drawn after the layout people know from chat apps.
import type { ReactNode } from "react";

const ICONS = {
  plus: "M10 4v12M4 10h12",
  send: "M10 16V4.5M5 9.5l5-5 5 5",
  search: "M9 15A6 6 0 1 0 9 3a6 6 0 0 0 0 12ZM13.5 13.5 17 17",
  write:
    "M11 4H5.5A1.5 1.5 0 0 0 4 5.500v9A1.500 1.500 0 0 0 5.500 16h9a1.500 1.500 0 0 0 1.500-1.500V9M8.500 11.500l.6-2.400L15 3.200a1.250 1.250 0 0 1 1.800 1.800l-5.900 5.900Z",
  seat: "M6.500 10V5.500A1.500 1.500 0 0 1 8 4h4a1.500 1.500 0 0 1 1.500 1.500V10M4 8.500v5A1.500 1.500 0 0 0 5.500 15h9a1.500 1.500 0 0 0 1.500-1.500v-5M6.500 11.500h7",
  copy: "M7.500 7.500h8v8h-8ZM12.500 7.500v-3h-8v8h3",
  up: "M7 9v7H4V9ZM7 9l3-5.500c1.200 0 1.800.8 1.600 2L11 8.500h4a1.300 1.300 0 0 1 1.300 1.600l-1.200 4.800A1.500 1.500 0 0 1 13.600 16H7",
  retry: "M15.500 8A6 6 0 1 0 16 11M16 4v4h-4",
} as const;
export const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg className="icon" viewBox="0 0 20 20" aria-hidden="true">
    <title>{name}</title>
    <path d={ICONS[name]} />
  </svg>
);

/** The line a chat shows while it opens an app, and after. */
export const ToolRow = ({ busy }: { busy?: boolean }) => (
  <p className="tool" data-busy={busy || undefined}>
    <i>
      <Icon name="seat" />
    </i>
    <span>{busy ? "Opening Harbour Hall" : "Harbour Hall"}</span>
  </p>
);

export const Composer = ({ children, ready }: { children?: ReactNode; ready?: boolean }) => (
  <div className="composer" aria-hidden="true">
    <p>{children ?? "Reply"}</p>
    <div>
      <Icon name="plus" />
      <span className="composer-app">
        <Icon name="seat" /> Harbour Hall
      </span>
      <i data-ready={ready || undefined}>
        <Icon name="send" />
      </i>
    </div>
  </div>
);

export const Reactions = () => (
  <div className="reactions" aria-hidden="true">
    <Icon name="copy" />
    <Icon name="up" />
    <Icon name="retry" />
  </div>
);
