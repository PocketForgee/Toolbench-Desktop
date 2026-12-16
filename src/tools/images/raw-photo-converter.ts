import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, ToolDef } from "../../core/types";

type Opt = { quality: number };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "raw-photo-converter",
  name: "RAW Photo Converter",
  category: "Images",
  template: "file",
  keywords: ["raw to jpg", "cr2 to jpg", "nef to jpg", "arw to jpg", "dng to jpg", "camera raw"],
  io: { in: "file[]", out: "image[]" },
  platforms: ["windows", "android"],
  options: {
    defaults: { quality: 92 },
    fields: [{ key: "quality", label: "Quality", type: "slider", min: 60, max: 100, ends: ["Smaller", "Best"] }],
  },
  about:
    "Turns camera RAW files (Canon CR2 and CR3, Nikon NEF, Sony ARW, Fujifilm RAF, Olympus ORF, Panasonic RW2, Pentax PEF, DNG) into JPG photos, upright and at full size, with the colours the camera chose. Phone DNG files that only hold a small preview are named as such.",
  file: {
    accept: [
      "image/x-adobe-dng",
      "image/x-canon-cr2",
      "image/x-nikon-nef",
      "image/x-sony-arw",
      "application/octet-stream",
    ],
    exts: [
      "dng",
      "cr2",
      "cr3",
      "crw",
      "nef",
      "nrw",
      "arw",
      "srf",
      "sr2",
      "raf",
      "orf",
      "rw2",
      "pef",
      "srw",
      "3fr",
      "erf",
      "kdc",
    ],
    reject: "Not a camera RAW file. Pick DNG, CR2, CR3, NEF, ARW, RAF, ORF, RW2 or PEF.",
    noun: ["RAW file", "RAW files"],
    verb: ["Converting", "Convert"],
    hint: "RAW files from a camera, any number at once.",
    hand: "converted on this phone",
  },
  run(input, o, ctx) {
    return runJob("formats", input, { op: "raw", quality: o.quality }, ctx.signal);
  },
  examples: [
    {
      name: "the biggest picture in the RAW comes out upright (engine test …raw_files_their_picture)",
      input: { files: [] },
    },
    { name: "edge: a RAW with only a thumbnail says so (engine test)", input: { files: [] } },
    { name: "invalid: a cut-short file is refused, never a crash (engine test)", input: { files: [] } },
  ],
};
export default def;
