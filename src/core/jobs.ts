// Heavy runs go to Rust (src-tauri/src/jobs.rs): per-file progress over a Channel, cancel by job id.
import { Channel, invoke } from "@tauri-apps/api/core";
import { openFd } from "./files";
import { PLATFORM } from "./catalog";
import { inTauri } from "./ipc";
import { ToolError, type FileJob, type FileProgress, type FileRef, type FileResult } from "./types";

/** Rust keeps the jobs of every window in one list, so each Windows window counts from a place of its own. */
let seq = PLATFORM === "windows" ? Math.floor(Math.random() * 4e9) : 0;

/** Rust reads a picked file through a fresh descriptor, and an earlier output by its cache path. */
export async function toSrc(f: FileRef) {
  return f.path ? { name: f.name, path: f.path } : { name: f.name, fd: await openFd(f.uri!) };
}

export function needsApp() {
  if (!inTauri()) throw new ToolError("This tool runs in the Toolbench app, not in a browser.");
}

export async function runJob(tool: string, job: FileJob, opts: object, signal: AbortSignal): Promise<FileResult> {
  needsApp();
  // An abort before the listener below is there would go unheard.
  signal.throwIfAborted();
  const id = ++seq;
  const ch = new Channel<FileProgress>();
  ch.onmessage = (p) => job.onFile?.(p);
  const files = await Promise.all(job.files.map(toSrc));
  signal.throwIfAborted();
  const cancel = () => invoke("cancel_job", { id });
  signal.addEventListener("abort", cancel);
  try {
    return await invoke<FileResult>("run_job", { id, tool, files, opts, onProgress: ch });
  } catch (e) {
    if (String(e) === "Cancelled") throw new DOMException("Cancelled", "AbortError");
    throw new ToolError(String(e));
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

export interface Probe {
  width: number;
  height: number;
  thumb: string;
}
/** Size and a thumbnail; `side` asks for a bigger one (the preview window). */
export async function probeImage(f: FileRef, side?: number): Promise<Probe> {
  try {
    return await invoke<Probe>("probe_image", { src: await toSrc(f), side });
  } catch (e) {
    throw new ToolError(String(e));
  }
}

export async function estimateImages(files: FileRef[], opts: object): Promise<{ before: number; after: number }> {
  return invoke("estimate_images", { files: await Promise.all(files.map(toSrc)), opts });
}
