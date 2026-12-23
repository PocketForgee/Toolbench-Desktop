// Files go through the native plugin (00-RULES §4): SAF content:// URIs and detached fds on Android, paths and
// numbered open files on Windows (android-plugin/src/desktop.rs). The calls are the same.
import { invoke } from "@tauri-apps/api/core";
import { PLATFORM } from "./catalog";
import { inTauri } from "./ipc";
import { extsOf, mimeOf } from "./mime";

import type { ByteFile, FileRef } from "./types";

export type PickedFile = FileRef & { uri: string };

/** Files from the Windows side, which names and sizes them but gives no type. */
export const typed = (files: Omit<PickedFile, "mime">[]): PickedFile[] =>
  files.map((f) => ({ ...f, mime: mimeOf(f.name) }));

let offered: PickedFile[] | null = null;
/** These files answer the next pickFiles instead of a dialog (src/shell/opener.ts). */
export function offerFiles(files: PickedFile[] | null) {
  offered = files;
}

/** Opens the system picker. `mimes` like ["image/*"]; empty means any file. `exts` sharpens the Windows filter. */
export async function pickFiles(mimes: string[] = [], multiple = true, exts?: string[]): Promise<PickedFile[]> {
  const files = await choose(mimes, multiple, exts);
  if (PLATFORM === "windows" && files[0]) opened = { on: location.hash, uri: files[0].uri };
  return files;
}
/** The file last opened, and on which screen: what "next to the original" means for a studio's own Save. */
let opened: { on: string; uri: string } | null = null;

async function choose(mimes: string[], multiple: boolean, exts?: string[]): Promise<PickedFile[]> {
  if (offered) {
    const files = offered;
    offered = null;
    return multiple ? files : files.slice(0, 1);
  }
  if (inTauri() && PLATFORM === "windows") {
    const r = await invoke<{ files: Omit<PickedFile, "mime">[] }>("plugin:toolkit|pick_files", {
      exts: exts?.length ? exts : extsOf(mimes),
      multiple,
    });
    return typed(r.files);
  }
  if (inTauri()) {
    const r = await invoke<{ files: PickedFile[] }>("plugin:toolkit|pick_files", { mimes, multiple });
    return r.files;
  }
  return browserPick(mimes, multiple);
}

/** A detached file descriptor for Rust. The caller (Rust) owns and closes it. */
export async function openFd(uri: string, mode: "r" | "w" = "r"): Promise<number> {
  const r = await invoke<{ fd: number }>("plugin:toolkit|open_fd", { uri, mode });
  return r.fd;
}

/** Ask where to save (ACTION_CREATE_DOCUMENT). Null when the user backs out. */
export async function createDocument(name: string, mime: string): Promise<string | null> {
  const r = await invoke<{ uri: string | null }>("plugin:toolkit|create_document", { name, mime });
  return r.uri;
}

/** Windows only: `dir` is a folder the user just chose, `beside` the original of this file. */
interface Where {
  dir?: string;
  beside?: string;
}
/**
 * Save straight into Downloads (MediaStore), or on Windows where Settings says. Returns the new file's content URI.
 */
export async function downloadsUri(name: string, mime: string, folder?: string, to?: Where): Promise<string> {
  const beside = to?.beside ?? (opened?.on === location.hash ? opened.uri : undefined);
  const more = PLATFORM === "windows" ? { dir: to?.dir, beside } : {};
  const r = await invoke<{ uri: string }>("plugin:toolkit|save_to_downloads", { name, mime, folder, ...more });
  lastSaved = r.uri;
  return r.uri;
}

/** The folder the last file went to, by name. */
export const savedIn = () =>
  (PLATFORM === "windows" && lastSaved?.split(/[\\/]/).slice(0, -1).filter(Boolean).pop()) || "Downloads";

/** Copy an app-cache file (a tool's output) to a content URI. */
export async function writeToUri(path: string, uri: string) {
  const fd = await openFd(uri, "w");
  await invoke("copy_to_fd", { path, fd });
  lastSaved = uri;
}

let lastSaved: string | null = null;
/** Windows: a toast button that shows the file just saved in Explorer. */
export const showSaved = (uri = lastSaved) =>
  PLATFORM === "windows" && inTauri() && uri
    ? { label: "Show in folder", run: () => void invoke("reveal", { path: uri }).catch(() => {}) }
    : undefined;

/** "Save as" for one output. False when the user backs out. */
export async function saveFileAs(f: { path: string; name: string; mime: string }): Promise<boolean> {
  const uri = await createDocument(f.name.slice(f.name.lastIndexOf("/") + 1), f.mime);
  if (uri) await writeToUri(f.path, uri);
  return !!uri;
}

/**
 * Saves outputs to Downloads, or on Windows where Settings or `to` says; phones before Android 10 get "Save as" for each file.
 * Returns how many were saved (fewer when the user backs out of "Save as").
 */
export async function saveFiles(
  files: { path: string; name: string; mime: string; beside?: string }[],
  dir?: string,
): Promise<number> {
  let saved = 0;
  for (const f of files) {
    let uri: string | null;
    // "photos/2024/a.jpg" (an extracted archive) keeps its folders under Downloads.
    const cut = f.name.lastIndexOf("/");
    const name = f.name.slice(cut + 1);
    const folder = cut > 0 ? f.name.slice(0, cut) : undefined;
    try {
      uri = await downloadsUri(name, f.mime, folder, { dir, beside: f.beside });
    } catch (e) {
      if (!String(e).includes("Android 10")) throw e;
      uri = await createDocument(name, f.mime);
    }
    if (!uri) continue;
    await writeToUri(f.path, uri);
    saved++;
  }
  return saved;
}

/** Text of a picked file (≤ 10 MB, UTF-8). */
export async function readTextFile(f: PickedFile): Promise<string> {
  if (!inTauri()) return browserFiles.get(f.uri)!.text();
  return invoke<string>("read_text", { src: { name: f.name, fd: await openFd(f.uri) } });
}

/** A picked file read in pieces: each piece is a fresh descriptor and a seek in Rust, or File.slice here. */
export function byteFile(f: PickedFile): ByteFile {
  if (!inTauri()) {
    const file = browserFiles.get(f.uri)!;
    return {
      name: f.name,
      size: file.size,
      read: async (o, n) => new Uint8Array(await file.slice(o, o + n).arrayBuffer()),
    };
  }
  return {
    name: f.name,
    size: f.size,
    read: async (offset, len) =>
      new Uint8Array(
        await invoke<ArrayBuffer>("read_range", { src: { name: f.name, fd: await openFd(f.uri) }, offset, len }),
      ),
  };
}

/** The Android share sheet; the browser's Web Share where it exists. */
export async function shareText(text: string, title: string) {
  if (inTauri()) return invoke("plugin:toolkit|share_text", { text, title });
  if (navigator.share) return navigator.share({ text, title });
  throw new Error("Sharing isn't available here. Copy the result instead.");
}

/** The Android share sheet with finished files (Android only: the app's FileProvider serves them). */
export async function shareFiles(files: { path: string; mime: string }[], title: string) {
  return invoke("plugin:toolkit|share_files", { files: files.map(({ path, mime }) => ({ path, mime })), title });
}

// ---------- browser fallback (vite dev only; heavy tools need the app) ----------
export const browserFiles = new Map<string, File>();

function browserPick(mimes: string[], multiple: boolean): Promise<PickedFile[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = multiple;
    input.accept = mimes.join(",");
    input.onchange = () =>
      resolve(
        [...(input.files ?? [])].map((f) => {
          const uri = URL.createObjectURL(f);
          browserFiles.set(uri, f);
          return { uri, name: f.name, size: f.size, mime: f.type };
        }),
      );
    input.click();
  });
}
