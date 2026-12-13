// The table studios read through the engine's "data" job (crates/engine/src/data.rs): a file is indexed once
// (row count, and where every 256th row starts), then shown page by page; filters and sorts write a new CSV.
import { runJob } from "../../core/jobs";
import { ToolError, type FileRef, type FileResult } from "../../core/types";

export type Opened = {
  head: string[];
  rows: number;
  encoding: string;
  delim: string;
  copy: string | null;
  index: string;
};
export type Filter = { col: number; op: string; value: string };
export type Query = { filters: Filter[]; sort: [number, boolean] | null; search: string };

export const PAGE = 200;
const never = new AbortController().signal;

export async function dataJob(files: FileRef[], op: object, signal = never): Promise<FileResult> {
  const r = await runJob("data", { files }, op, signal);
  if (!r.outputs.length && !r.text && r.errors[0]) throw new ToolError(r.errors[0][1]);
  return r;
}

/** A cache file the engine made, as a file the next job can read. */
export const cacheRef = (path: string, name: string): FileRef => ({ name, size: 0, mime: "text/csv", path });

/** The first rows straight from the top of the file: shown while the rest is counted. */
export async function firstRows(src: FileRef, signal = never) {
  const r = await dataJob([src], { op: "page", start: 0, count: PAGE, index: null }, signal);
  const v = JSON.parse(r.text ?? "{}") as {
    rows: string[][];
    meta: { head: string[]; delim: string; encoding: string } | null;
  };
  if (!v.meta) throw new ToolError("This file is empty.");
  return v;
}

export async function indexOf(src: FileRef, signal = never): Promise<Opened> {
  return JSON.parse((await dataJob([src], { op: "index" }, signal)).text ?? "{}") as Opened;
}

export async function pageOf(src: FileRef, o: Opened, page: number): Promise<string[][]> {
  const r = await dataJob([src], { op: "page", start: page * PAGE, count: PAGE, index: o.index });
  return (JSON.parse(r.text ?? "{}") as { rows: string[][] }).rows;
}

export async function runQuery(src: FileRef, q: Query, signal = never): Promise<Opened> {
  const r = await dataJob(
    [src],
    { op: "query", filters: q.filters, sort: q.sort, columns: null, search: q.search },
    signal,
  );
  return JSON.parse(r.text ?? "{}") as Opened;
}

export const OPS: [string, string][] = [
  ["contains", "contains"],
  ["=", "is"],
  ["!=", "is not"],
  [">", ">"],
  [">=", "≥"],
  ["<", "<"],
  ["<=", "≤"],
  ["starts", "starts with"],
  ["ends", "ends with"],
  ["!contains", "doesn't contain"],
  ["empty", "is empty"],
  ["!empty", "isn't empty"],
];
