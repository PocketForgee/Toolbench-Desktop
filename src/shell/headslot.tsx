// A place in the tool screen's app bar for a tool's own compact actions ("Open another PDF"), so they don't
// take a full-width button at the bottom of the screen.
import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const HeadSlot = createContext<HTMLElement | null>(null);

/** Puts `children` in the app bar, before the star. */
export function HeadAction({ children }: { children: ReactNode }) {
  const slot = useContext(HeadSlot);
  return slot ? createPortal(children, slot) : null;
}
