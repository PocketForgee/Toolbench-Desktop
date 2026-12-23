// Windows: what would be lost by leaving a screen or closing the window. The phone keeps its own behaviour, so nothing
// is noted there. Screens use the hooks in src/shell/unsaved.ts.
import { invoke } from "@tauri-apps/api/core";
import { PLATFORM } from "./catalog";
import { inTauri } from "./ipc";

/** "work" runs on when its screen is left, and a "result" waits there; an "edit" is lost with its screen. */
export type Kind = "work" | "result" | "edit";
const held = new Map<string, Kind>();

/** What to ask about: before closing anything counts, before leaving a screen only edits do. */
export function atStake(of: Map<string, Kind>, leaving: boolean): Kind | null {
  const kinds = [...of.values()];
  if (leaving) return kinds.includes("edit") ? "edit" : null;
  return (["work", "edit", "result"] as const).find((k) => kinds.includes(k)) ?? null;
}
export const unsaved = (leaving: boolean) => atStake(held, leaving);

const send = () => void (inTauri() && invoke("hold", { on: held.size > 0 }).catch(() => {}));

export function setUnsaved(key: string, kind: Kind | null) {
  if (PLATFORM !== "windows") return;
  const was = held.size > 0;
  if (kind) held.set(key, kind);
  else held.delete(key);
  if (was !== held.size > 0) send();
}

/** The user kept the window open: ask again before the next close. */
export const stillHere = send;
