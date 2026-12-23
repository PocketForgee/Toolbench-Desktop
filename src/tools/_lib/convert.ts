// Converters that decode outside the Rust engine: the webview (SVG, AVIF: 0 MB added) or Android's own decoder
// (HEIC). Each file is converted in turn; failures are per file, like the engine's jobs.
import { invoke } from "@tauri-apps/api/core";
import { readAll } from "../../core/bytes";
import { byteFile, type PickedFile } from "../../core/files";
import { inTauri } from "../../core/ipc";
import { runJob } from "../../core/jobs";
import {
  ToolError,
  type FileJob,
  type FileResult,
  type FileSpec,
  type OptionField,
  type ToolDef,
} from "../../core/types";

export type Out = "jpg" | "png";
export type ConvOpt = { quality: number; maxSide: number };

export const QUALITY: OptionField = {
  key: "quality",
  label: "Quality",
  type: "slider",
  min: 40,
  max: 100,
  ends: ["Smaller file", "Sharper"],
};
export const MAX_SIDE: OptionField = {
  key: "maxSide",
  label: "Longest side at most",
  type: "chips",
  choices: [
    [0, "Keep"],
    [1600, "1600"],
    [2048, "2048"],
    [3000, "3000"],
  ],
};

const stem = (n: string) => n.replace(/\.[^.]+$/, "");
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Runs `one` per file and gathers outputs and per-file errors. */
async function eachFile(
  input: FileJob,
  signal: AbortSignal,
  one: (
    f: PickedFile,
    index: number,
  ) => Promise<FileResult["outputs"][number] | { data: string; name: string; mime: string }>,
): Promise<FileResult> {
  const outputs: FileResult["outputs"] = [];
  const items: object[] = [];
  const errors: [number, string][] = [];
  const total = input.files.length;
  for (const [index, f] of input.files.entries()) {
    signal.throwIfAborted();
    try {
      const r = await one(f as PickedFile, index);
      if ("data" in r) items.push({ ...r, index });
      else outputs.push({ ...r, index });
      input.onFile?.({ index, done: index + 1, total, error: null });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") throw e;
      errors.push([index, message(e)]);
      input.onFile?.({ index, done: index + 1, total, error: message(e) });
    }
  }
  if (items.length) {
    const r = await runJob("write-files", { files: [] }, { items }, signal);
    outputs.push(...r.outputs);
    errors.push(...r.errors);
  }
  return { outputs, errors };
}

/** Draws a picture URL the webview can decode into a PNG or JPEG, base64. */
export async function rasterize(
  url: string,
  size: (w: number, h: number) => [number, number],
  o: { format: Out; quality?: number; bg?: string },
): Promise<string> {
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    throw new ToolError("This picture can't be opened. It may be damaged, or this device can't read its format.");
  }
  const [w, h] = size(img.naturalWidth || 300, img.naturalHeight || 150).map((v) =>
    Math.max(1, Math.min(8192, Math.round(v))),
  );
  const c = document.createElement("canvas");
  c.width = w!;
  c.height = h!;
  const ctx = c.getContext("2d")!;
  // JPEG has no transparency: white (or the chosen colour) shows instead of black.
  if (o.bg || o.format === "jpg") {
    ctx.fillStyle = o.bg || "#ffffff";
    ctx.fillRect(0, 0, w!, h!);
  }
  ctx.drawImage(img, 0, 0, w!, h!);
  const type = o.format === "png" ? "image/png" : "image/jpeg";
  return c.toDataURL(type, (o.quality ?? 90) / 100).replace(/^data:[^,]+,/, "");
}

export const fit =
  (max: number) =>
  (w: number, h: number): [number, number] => {
    const s = max > 0 ? Math.min(1, max / Math.max(w, h)) : 1;
    return [w * s, h * s];
  };

interface Meta<Opt> {
  id: string;
  name: string;
  keywords: string[];
  about: string;
  file: Partial<FileSpec>;
  options: { defaults: Opt; fields: OptionField[] };
  io?: ToolDef<FileJob, FileResult, Opt>["io"];
  one: (f: PickedFile, o: Opt) => Promise<{ data: string; name: string; mime: string } | FileResult["outputs"][number]>;
  examples: [string, string, string];
}

export function convertTool<Opt>(m: Meta<Opt>): ToolDef<FileJob, FileResult, Opt> {
  return {
    id: m.id,
    name: m.name,
    category: "Images",
    template: "file",
    keywords: m.keywords,
    io: m.io ?? { in: "image[]", out: "image[]" },
    platforms: ["windows", "android"],
    about: m.about,
    file: { verb: ["Converting", "Done"], hand: "done on this device", thumbs: false, ...m.file } as FileSpec,
    options: m.options,
    run: (input, o, ctx) => eachFile(input, ctx.signal, (f) => m.one(f, o)),
    examples: m.examples.map((name) => ({ name, input: { files: [] } })),
  };
}

/** The file as a blob URL of the given type, so the webview decodes it. */
export async function blobUrl(f: PickedFile, type: string, what: string): Promise<string> {
  const bytes = await readAll(byteFile(f), 200 << 20, what);
  return URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type }));
}

/** HEIC/HEIF through the system's decoder: Android 9+, or Windows with its HEIF and HEVC extensions. */
export async function nativeConvert(f: PickedFile, format: Out, o: ConvOpt) {
  if (!inTauri()) throw new ToolError("HEIC photos open in the Toolbench app, not in a browser.");
  const r = await invoke<{ path: string; size: number }>("plugin:toolkit|convert_image", {
    uri: f.uri,
    name: stem(f.name),
    format,
    quality: o.quality,
    maxSide: o.maxSide,
  });
  return {
    index: 0,
    path: r.path,
    name: `${stem(f.name)}.${format}`,
    size: r.size,
    mime: format === "png" ? "image/png" : "image/jpeg",
  };
}

export const outName = (f: PickedFile, ext: string) => `${stem(f.name)}.${ext}`;
