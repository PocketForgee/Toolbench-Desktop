// Shared by the Windows-only tools (src-tauri/src/desktop.rs does the work).
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { needsApp } from "../../core/jobs";

export type Move = { from: string; to: string };
export type Moved = { done: Move[]; failed: [Move, string][]; made: string[] };

export async function pickFolder(): Promise<string | null> {
  needsApp();
  return invoke<string | null>("pick_folder");
}

export const reveal = (path: string) => invoke("reveal", { path });

/** Files counted so far while a walk runs, polled from the engine. */
export function useWalkCount(busy: boolean) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => void invoke<number>("fs_progress").then(setN, () => undefined), 300);
    return () => clearInterval(t);
  }, [busy]);
  return busy ? n : 0;
}

export const cancelWalk = () => invoke("fs_cancel");

/** The last path part, for headings: "C:\Users\me\Photos" gives "Photos". */
export const baseName = (p: string) =>
  p
    .replace(/[\\/]+$/, "")
    .split(/[\\/]/)
    .pop() || p;

/** Path relative to `root`, for short lists. */
export const relTo = (root: string, p: string) =>
  p.toLowerCase().startsWith(root.toLowerCase()) ? p.slice(root.length).replace(/^[\\/]/, "") || "." : p;

/** Moves grouped by destination folder, biggest group first. */
export function byFolder(root: string, moves: Move[]): [string, number][] {
  const m = new Map<string, number>();
  for (const x of moves) {
    const dir = relTo(root, x.to.replace(/[\\/][^\\/]*$/, ""));
    m.set(dir, (m.get(dir) ?? 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
