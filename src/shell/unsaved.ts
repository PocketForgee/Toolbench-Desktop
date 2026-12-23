// "You haven't saved this" on Windows, where one click, key or dropped file leaves a screen or replaces its file.
import { useEffect, useId, useState } from "react";
import { PLATFORM } from "../core/catalog";
import { setUnsaved, type Kind } from "../core/unsaved";
import { confirmBox } from "../ui/feedback";

/** While `on`, leaving the screen (not for "work" and "result") or closing the window asks first. */
export function useHold(on: boolean, kind: Kind = "edit") {
  const id = useId();
  useEffect(() => {
    setUnsaved(id, on ? kind : null);
    return () => setUnsaved(id, null);
  }, [id, on, kind]);
}

/** `ask` is whether something would be lost; true when it may go. */
export const mayReplace = async (ask: boolean) =>
  PLATFORM !== "windows" ||
  !ask ||
  confirmBox("Replace your work?", "What you made here isn't saved. Opening another file removes it.", "Replace it");

/**
 * Watches `work`, a value that is new after each edit. `any` is false while there is nothing to lose.
 * `kept()` says it is saved (or, given a value, that this one came from a file); `free()` asks before replacing it.
 */
export function useUnsaved(work: unknown, any: boolean, hold = true) {
  const [saved, setSaved] = useState<unknown>(work);
  const dirty = any && !Object.is(work, saved);
  useHold(hold && dirty);
  return { kept: (value: unknown = work) => setSaved(() => value), free: () => mayReplace(dirty) };
}
