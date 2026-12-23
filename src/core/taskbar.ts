// Windows: how far the running work is, on the taskbar button (src-tauri/src/window.rs). Does nothing on the phone.
import { invoke } from "@tauri-apps/api/core";
import { PLATFORM } from "./catalog";
import { inTauri } from "./ipc";
import { setUnsaved } from "./unsaved";

const jobs = new Map<string, number>();
let shown: number | null = null;

/** The percentage for the button: the average of what runs, or null when nothing does. */
export function percent(of: Map<string, number>) {
  if (!of.size) return null;
  return Math.round(([...of.values()].reduce((a, b) => a + b, 0) / of.size) * 100);
}

const send = () => void invoke("taskbar", { progress: shown }).catch(() => {});

/** `p` from 0 to 1 while job `id` runs, null when it ends. */
export function taskbar(id: string, p: number | null) {
  if (PLATFORM !== "windows" || !inTauri()) return;
  if (p == null) jobs.delete(id);
  else jobs.set(id, p);
  setUnsaved(`job:${id}`, p == null ? null : "work");
  const now = percent(jobs);
  if (now === shown) return;
  shown = now;
  send();
}
