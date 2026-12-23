import { useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./base.css";
import { Switcher } from "./switcher.js";
import { readVersion, type Version, withVersion } from "./version.js";
import { StickerPage } from "./versions/sticker/page.js";
import { TravelPage } from "./versions/travel/page.js";

function App() {
  const [version, setVersion] = useState(() => readVersion(window.location.search));
  const keep = useRef<string>(undefined);

  // Both versions use the same section ids, so the reader stays in the same section.
  useLayoutEffect(() => {
    document.documentElement.dataset.version = version;
    if (keep.current) document.getElementById(keep.current)?.scrollIntoView({ behavior: "instant" });
  }, [version]);

  const change = (next: Version) => {
    const sections = [...document.querySelectorAll<HTMLElement>("main > section[id]")];
    keep.current = sections.findLast((section) => section.getBoundingClientRect().top < window.innerHeight / 3)?.id;
    window.history.replaceState(null, "", withVersion(window.location.href, next));
    setVersion(next);
  };

  return (
    <>
      {version === "sticker" ? <StickerPage /> : <TravelPage />}
      <Switcher version={version} onChange={change} />
    </>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(<App />);
