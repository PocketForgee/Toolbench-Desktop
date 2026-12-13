import { fmtBytes } from "../../core/format";
import type { ByteFile, Stat, ToolDef } from "../../core/types";
import { detect, extFits, extOf } from "../_lib/filetype";
import { memFile } from "../../core/bytes";

const def: ToolDef<ByteFile, Stat[]> = {
  id: "file-type-detector",
  name: "File Type Detector",
  category: "Files",
  template: "inspect",
  keywords: [
    "file type",
    "what is this file",
    "magic number",
    "file signature",
    "wrong extension",
    "unknown file",
    "mime type",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Tells what a file really is from its first bytes, not its name, and warns when the extension doesn't match: a .jpg that's really a PDF, an .apk sent as .zip, or a download with no extension at all.",
  inspect: { accept: [], exts: [], hint: "Any file. Only its first 64 KB are read." },
  async run(f) {
    const head = await f.read(0, 65536);
    const kind = detect(head);
    const e = extOf(f.name);
    const fits = extFits(f.name, kind);
    const out: Stat[] = [
      { label: "This file is", value: kind.type },
      { label: "Usual extension", value: kind.ext ? `.${kind.ext}` : "none" },
      { label: "MIME type", value: kind.mime },
      { label: "Name ends in", value: e ? `.${e}` : "no extension" },
      {
        label: "Name matches",
        value: fits
          ? "Yes"
          : e
            ? `No: it's named .${e} but it's a ${kind.type}. Rename it to .${kind.ext} to open it.`
            : `No extension: add .${kind.ext} to open it.`,
      },
      { label: "Size", value: fmtBytes(f.size) },
    ];
    return out;
  },
  examples: [
    {
      name: "a PNG named .jpg",
      input: memFile("photo.jpg", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13])),
      expect: (r) => r[0]!.value === "PNG image" && r[4]!.value.startsWith("No: it's named .jpg"),
    },
    {
      name: "a Word file inside its ZIP",
      input: memFile("report.docx", "PK\x03\x04" + "\0".repeat(26) + "[Content_Types].xml....word/document.xml"),
      expect: (r) => r[0]!.value === "Word document" && r[4]!.value === "Yes",
    },
    {
      name: "edge: JSON text with no extension",
      input: memFile("data", '{"a": [1, 2]}'),
      expect: (r) => r[0]!.value === "JSON" && r[4]!.value === "No extension: add .json to open it.",
    },
    {
      name: "edge: empty file",
      input: memFile("empty.bin", ""),
      expect: (r) => r[0]!.value === "Empty file" && r[4]!.value === "Yes",
    },
  ],
};
export default def;
