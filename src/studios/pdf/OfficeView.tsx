// DOCX and PPTX viewers: the engine lays the document out as a PDF in the app cache (crates/engine/src/pdfin.rs),
// then the PDF Viewer shows it, with find. Read-only; nothing leaves the phone.
import { pickFiles } from "../../core/files";
import { ToolError } from "../../core/types";
import type { AnyDef } from "../../templates/common";
import { asRef, describe, pdfJob, type Opened } from "./core";
import Viewer from "./Viewer";

const KIND = {
  "docx-viewer": {
    noun: "document",
    from: "docx",
    mime: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/octet-stream"],
    ext: /\.(docx|docm|dotx)$/i,
    wrong: "Not a Word file. Pick a .docx (old .doc files aren't supported).",
  },
  "pptx-viewer": {
    noun: "presentation",
    from: "pptx",
    mime: ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/octet-stream"],
    ext: /\.(pptx|pptm|ppsx|potx)$/i,
    wrong: "Not a PowerPoint file. Pick a .pptx (old .ppt files aren't supported).",
  },
} as const;

export default function OfficeView({ def }: { def: AnyDef }) {
  const k = KIND[def.id as keyof typeof KIND] ?? KIND["docx-viewer"];
  const pick = async (): Promise<Opened[]> => {
    const [f] = await pickFiles([...k.mime], false);
    if (!f) return [];
    if (!k.ext.test(f.name)) throw new ToolError(k.wrong);
    const r = await pdfJob([f], { op: "toPdf", from: k.from });
    const o = r.outputs[0];
    if (!o) throw new ToolError(r.errors[0]?.[1] ?? "This file couldn't be opened.");
    const file = asRef(o);
    return [{ file, map: await describe(file) }];
  };
  return <Viewer def={def} pick={pick} noun={k.noun} />;
}
