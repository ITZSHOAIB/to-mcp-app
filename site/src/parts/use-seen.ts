import { type RefObject, useEffect, useState } from "react";

export const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Whether the element is on screen now, and whether it ever was. */
export function useSeen(ref: RefObject<Element | null>, threshold = 0.4, rootMargin = "0px") {
  const [seen, setSeen] = useState({ now: false, ever: false });
  useEffect(() => {
    if (!ref.current) return;
    const watch = new IntersectionObserver(
      ([entry]) => setSeen((was) => ({ now: !!entry?.isIntersecting, ever: was.ever || !!entry?.isIntersecting })),
      { threshold, rootMargin },
    );
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [ref, threshold, rootMargin]);
  return seen;
}
