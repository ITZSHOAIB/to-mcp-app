// Original artwork for this page. Each sticker is drawn twice: once as the white die-cut edge, once in colour.
import { type PointerEvent, type ReactNode, useEffect, useRef } from "react";

function Sticker({ box, className, children }: { box: string; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number }>(null);
  const at = useRef({ x: 0, y: 0 });

  // Slaps on once, when it first comes into view.
  useEffect(() => {
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        entry.target.setAttribute("data-on", "");
        watch.disconnect();
      },
      { threshold: 0.4 },
    );
    if (ref.current) watch.observe(ref.current);
    return () => watch.disconnect();
  }, []);

  // A mouse can pick a sticker up and put it somewhere else. Touch keeps scrolling the page.
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.dataset.held = "";
    grab.current = { x: event.clientX - at.current.x, y: event.clientY - at.current.y };
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!grab.current) return;
    at.current = { x: event.clientX - grab.current.x, y: event.clientY - grab.current.y };
    event.currentTarget.style.translate = `${at.current.x}px ${at.current.y}px`;
  };
  const drop = (event: PointerEvent<HTMLDivElement>) => {
    grab.current = null;
    delete event.currentTarget.dataset.held;
  };

  return (
    <div
      ref={ref}
      className={`stk ${className}`}
      aria-hidden="true"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={drop}
      onPointerCancel={drop}
    >
      <svg viewBox={box}>
        <title>Sticker</title>
        <g className="die">{children}</g>
        <g>{children}</g>
      </svg>
    </div>
  );
}
const INK = "#1a1719";
const line = { stroke: INK, strokeWidth: 5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const CardSticker = ({ className = "" }) => (
  <Sticker box="0 0 200 180" className={className}>
    <path
      {...line}
      fill="#ff9ec7"
      d="M36 22h128a16 16 0 0 1 16 16v74l-46 46H36a16 16 0 0 1-16-16V38a16 16 0 0 1 16-16Z"
    />
    <path {...line} fill="#fff" d="M180 112c-20-4-34-2-42 4-7 6-8 20-4 42Z" />
    <circle {...line} cx="52" cy="56" r="11" fill="#ffd24a" />
    <path {...line} fill="none" d="M78 50h66M78 64h38" />
    <circle {...line} cx="52" cy="104" r="11" fill="#7cb8ff" />
    <path {...line} fill="none" d="M78 98h40M78 112h26" />
  </Sticker>
);

export const BubbleSticker = ({ className = "" }) => (
  <Sticker box="0 0 200 190" className={className}>
    <path
      {...line}
      fill="#ffd24a"
      d="M44 20h112a26 26 0 0 1 26 26v66a26 26 0 0 1-26 26H92l-38 34 4-34H44a26 26 0 0 1-26-26V46a26 26 0 0 1 26-26Z"
    />
    <path {...line} fill="#ff9ec7" d="M60 44h80a8 8 0 0 1 8 8v36l-22 22H60a8 8 0 0 1-8-8V52a8 8 0 0 1 8-8Z" />
    <path {...line} fill="#fff" d="M148 88c-10-2-16-1-20 2s-4 10-2 20Z" />
    <path {...line} fill="none" d="M68 64h48M68 82h28" />
  </Sticker>
);

export const PlugSticker = ({ className = "" }) => (
  <Sticker box="0 0 220 170" className={className}>
    <path {...line} strokeWidth="13" fill="none" d="M20 128c34 26 58 12 56-18-1-18 6-26 22-26" />
    <path
      {...line}
      fill="#7cb8ff"
      d="M98 52h36a32 32 0 0 1 0 64H98a8 8 0 0 1-8-8V60a8 8 0 0 1 8-8Z"
      transform="rotate(-8 120 84)"
    />
    <path {...line} fill="#fff" d="M164 58h30v12h-30zM168 88h30v12h-30z" transform="rotate(-8 170 80)" />
    <path {...line} fill="none" d="M108 68v32M120 68v32" transform="rotate(-8 120 84)" />
  </Sticker>
);

export const LockSticker = ({ className = "" }) => (
  <Sticker box="0 0 170 200" className={className}>
    <path {...line} fill="#fff" d="M42 92V64a43 43 0 0 1 86 0v28h-20V66a23 23 0 0 0-46 0v26Z" />
    <rect {...line} x="22" y="88" width="126" height="92" rx="20" fill="#8fdc9a" />
    <path {...line} fill={INK} d="M85 118a11 11 0 0 1 6 20l4 18H75l4-18a11 11 0 0 1 6-20Z" />
  </Sticker>
);

export const FileSticker = ({ className = "" }) => (
  <Sticker box="0 0 170 200" className={className}>
    <path
      {...line}
      fill="#fff6dc"
      d="M36 20h66l46 46v98a16 16 0 0 1-16 16H36a16 16 0 0 1-16-16V36a16 16 0 0 1 16-16Z"
    />
    <path {...line} fill="#ffd24a" d="M102 20v34a12 12 0 0 0 12 12h34Z" />
    <path
      {...line}
      strokeWidth="7"
      fill="none"
      d="M66 94c-12 0-10 8-10 14s-2 12-10 12c8 0 10 6 10 12s-2 14 10 14M102 94c12 0 10 8 10 14s2 12 10 12c-8 0-10 6-10 12s2 14-10 14"
    />
  </Sticker>
);
