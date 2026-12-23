// What the PDF studios share: open a PDF, read its map (pages, fields, bookmarks), draw pages as pictures on
// demand, run an engine op and save. Everything is in "seen" points: the page as shown, top left, y down.
import { convertFileSrc } from "@tauri-apps/api/core";
import { pickFiles, savedIn, saveFiles } from "../../core/files";
import { runJob } from "../../core/jobs";
import type { FileRef, FileResult } from "../../core/types";

export type Size = { w: number; h: number };
export type Rect = [x: number, y: number, w: number, h: number];
export type FieldInfo = {
  name: string;
  kind: "text" | "check" | "radio" | "choice" | "signature";
  value: string;
  options: string[];
  multiline: boolean;
  readonly: boolean;
  widgets: { page: number; rect: Rect; on: string }[];
};
export type PdfMap = {
  pages: Size[];
  fields: FieldInfo[];
  outline: { level: number; title: string; page: number }[];
};
export type Opened = { file: FileRef; map: PdfMap };

const never = new AbortController().signal;

/** Runs one PDF op on one file; a failure for that file throws. */
export async function pdfJob(files: FileRef[], op: object, signal = never): Promise<FileResult> {
  const r = await runJob("pdf", { files }, op, signal);
  if (!r.outputs.length && !r.text && r.errors[0]) throw new Error(r.errors[0][1]);
  return r;
}

export async function describe(file: FileRef, signal = never): Promise<PdfMap> {
  const r = await pdfJob([file], { op: "describe" }, signal);
  return JSON.parse(r.text ?? "{}") as PdfMap;
}

export async function openPdf(multiple = false): Promise<Opened[]> {
  const files = await pickFiles(["application/pdf"], multiple);
  const out: Opened[] = [];
  for (const file of files) out.push({ file, map: await describe(file) });
  return out;
}

/** The output of a job as a file the next job can read. */
export const asRef = (o: FileResult["outputs"][number]): FileRef => ({
  name: o.name,
  size: o.size,
  mime: o.mime,
  path: o.path,
});

/** A dpi that draws a page `px` pixels wide; pages are at most 300 dpi. */
export const dpiFor = (page: Size, px: number) => Math.max(24, Math.min(300, Math.round((px * 72) / page.w)));

// Page pictures: one engine render each, cached by file, page and dpi, two at a time.
const cache = new Map<string, Promise<string>>();
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(f: () => Promise<T>): Promise<T> {
  if (running >= 2) await new Promise<void>((r) => waiting.push(r));
  running++;
  try {
    return await f();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

const keyOf = (f: FileRef) => f.path ?? f.uri ?? f.name;

export function pageUrl(file: FileRef, page: number, dpi: number): Promise<string> {
  const key = `${keyOf(file)}|${page}|${dpi}`;
  let p = cache.get(key);
  if (!p) {
    p = slot(async () => {
      const r = await pdfJob([file], { op: "render", pages: String(page), format: "jpg", dpi, quality: 82 });
      const o = r.outputs[0];
      if (!o) throw new Error("This page couldn't be drawn.");
      return convertFileSrc(o.path);
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

export const NOT_SAVED = "Not saved.";
/** Saves a job's files to Downloads; the message to show. */
export async function saveResult(r: FileResult): Promise<string> {
  const n = await saveFiles(r.outputs);
  if (!n) return NOT_SAVED;
  return n === 1 ? `Saved ${r.outputs[0]!.name} to ${savedIn()}.` : `Saved ${n} files to ${savedIn()}.`;
}

/** A pointer's place on an element showing a page `size` wide and high, in seen points. */
export function pointIn(e: { clientX: number; clientY: number }, el: Element, size: Size): [number, number] {
  const b = el.getBoundingClientRect();
  return [((e.clientX - b.left) / b.width) * size.w, ((e.clientY - b.top) / b.height) * size.h];
}

/** Moves one item of a list to another place. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return list;
  const next = list.slice();
  const [it] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, it!);
  return next;
}

/** A picture file as a data URL no wider or taller than `max` pixels (big photos would slow the engine). */
export async function imageData(blob: Blob, max = 1600): Promise<{ url: string; w: number; h: number }> {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const png = blob.type === "image/png";
  return { url: c.toDataURL(png ? "image/png" : "image/jpeg", 0.9), w: c.width, h: c.height };
}
