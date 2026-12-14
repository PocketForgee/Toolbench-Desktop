// Chaining (00-RULES §4, PHASE-02 step 9): Send to is built from io types; outputs are handed over in memory.
import { create } from "zustand";
import { byId, PLATFORM } from "./catalog";
import { db } from "./db";
import { builtIds, loadTool } from "./registry";
import { useApp } from "./store";
import type { IO, ToolDef } from "./types";

/** What one tool hands to the next. Files are app-cache paths (outputs) or content URIs (picked or shared). */
export interface Handoff {
  to: string;
  from?: string;
  io: IO;
  value: unknown;
}

export const useHandoff = create<{ pending: Handoff | null }>(() => ({ pending: null }));

/** Take the input waiting for this tool, once. */
export function takeHandoff(toolId: string): Handoff | null {
  const h = useHandoff.getState().pending;
  if (!h || h.to !== toolId) return null;
  useHandoff.setState({ pending: null });
  return h;
}

/** `image[]` output also fits a `file[]` input (any file tool can take photos). */
export const accepts = (inIo: IO, outIo: IO) =>
  inIo === outIo || (inIo === "file[]" && (outIo === "image[]" || outIo === "pdf" || outIo === "pdf[]"));

/** Templates whose screen reads a handoff; others would open empty, so they aren't offered. */
export const TAKES_HANDOFF = new Set(["text", "file"]);

let ioCache: Map<string, ToolDef["io"]> | null = null;
async function ioOfBuilt() {
  if (!ioCache) {
    const defs = await Promise.all(builtIds().map(loadTool));
    ioCache = new Map(defs.filter((d) => d && TAKES_HANDOFF.has(d.template)).map((d) => [d!.id, d!.io]));
  }
  return ioCache;
}

/** Built tools that take this output, Android ones only, never the sender itself. */
export async function consumersOf(out: IO, from: string): Promise<string[]> {
  if (out === "none") return [];
  const io = await ioOfBuilt();
  return [...io.entries()]
    .filter(([id, x]) => id !== from && accepts(x.in, out) && byId.get(id)?.platforms.includes(PLATFORM))
    .map(([id]) => id);
}

/** Hand the value over and count the chain; the second time a pair is used it is offered as a pipeline. */
export async function sendTo(from: string, to: string, io: IO, value: unknown) {
  useHandoff.setState({ pending: { from, to, io, value } });
  const p = await db.recordChain([from, to]);
  return p.uses === 2 && !p.saved ? p : null;
}

export async function savePipeline(id: number) {
  await db.savePipeline(id, true);
  await useApp.getState().refreshPipelines();
}
