// Motion that CSS alone can't do, for the Windows app (DESIGN.md §9). On the phone every function here does nothing.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { PLATFORM } from "../core/catalog";

/** True only in the Windows app; the phone's bundle drops what depends on it. */
export const PC = (__PC__ || import.meta.env.DEV) && PLATFORM === "windows";

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)"; // --ease
/** "Animation effects" is off in Windows' settings. */
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** `v` as it was while `open`, for as long as a dialog or a message takes to fade away, so it never empties first. */
export function useHeld<T>(open: boolean, v: T): T {
  const [held, setHeld] = useState<{ v: T } | null>(null);
  if (PC && open && (!held || !Object.is(held.v, v))) setHeld({ v });
  useEffect(() => {
    if (open || !held) return;
    const h = setTimeout(() => setHeld(null), 220);
    return () => clearTimeout(h);
  }, [open, held]);
  return !open && held ? held.v : v;
}

/** The chosen item's background (its ::before) slides over from the item chosen before. */
export function useGlide(box: RefObject<HTMLElement | null>, chosen: string, key: unknown) {
  const last = useRef<Element | null>(null);
  useLayoutEffect(() => {
    if (!PC) return;
    const to = box.current?.querySelector(chosen) ?? null;
    const from = last.current;
    last.current = to;
    if (!to || !from?.isConnected || from === to || still()) return;
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    if (!a.width || !b.width) return;
    to.animate(
      [
        {
          transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`,
        },
        { transform: "none" },
      ],
      { duration: 220, easing: EASE, pseudoElement: "::before" },
    );
  }, [box, chosen, key]);
}

/** Rows that join a list fade in, and the others slide to their new places. `key` changes when the rows do. */
export function useFlip(list: RefObject<HTMLElement | null>, key: string) {
  const places = useRef(new Map<Element, [x: number, y: number]>());
  useLayoutEffect(() => {
    if (!PC) return;
    const rows = [...(list.current?.children ?? [])] as HTMLElement[];
    const old = places.current;
    places.current = new Map(rows.map((r) => [r, [r.offsetLeft, r.offsetTop]]));
    // A list that has just appeared comes in with its screen.
    if (rows.length > 200 || !rows.some((r) => old.has(r)) || still()) return;
    for (const r of rows) {
      const was = old.get(r);
      const [x, y] = places.current.get(r)!;
      if (!was)
        r.animate(
          [
            { opacity: 0, transform: "translateY(8px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 240, easing: EASE },
        );
      else if (was[0] !== x || was[1] !== y)
        r.animate([{ transform: `translate(${was[0] - x}px, ${was[1] - y}px)` }, { transform: "none" }], {
          duration: 220,
          easing: EASE,
        });
    }
  }, [list, key]);
}

/** Runs a change of the whole window's look, such as the theme, as a short cross-fade. */
export function crossfade(change: () => void) {
  if (PC && "startViewTransition" in document && !still()) document.startViewTransition(change);
  else change();
}
