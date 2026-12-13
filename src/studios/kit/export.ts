// Saving studio documents as files: a PDF the engine lays out (job "doc-pdf"), or plain text.
import { saveFiles } from "../../core/files";
import { runJob } from "../../core/jobs";
import type { PdfDoc } from "../../core/pdfdoc";

/** A file name from a title: no path characters, at most 80 long. */
export const fileName = (title: string, fallback: string) =>
  title
    .replace(/[\\/:*?"<>|\r\n]+/g, " ")
    .trim()
    .slice(0, 80) || fallback;

/** Lays out the document, then asks where to save it; resolves to the number of files saved. */
export async function savePdf(doc: PdfDoc) {
  const r = await runJob("doc-pdf", { files: [] }, { docs: [doc] }, new AbortController().signal);
  if (r.errors.length) throw new Error(r.errors[0]![1]);
  return saveFiles(r.outputs);
}
