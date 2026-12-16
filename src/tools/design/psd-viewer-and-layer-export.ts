import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, ToolDef } from "../../core/types";

type Opt = { save: "image" | "layers" | "both"; format: "png" | "jpg" };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "psd-viewer-and-layer-export",
  name: "PSD Viewer & Layer Export",
  category: "Design",
  template: "file",
  keywords: ["open psd", "psd viewer", "psd to png", "psd to jpg", "photoshop layers", "extract layers"],
  io: { in: "file[]", out: "image[]" },
  platforms: ["windows", "android"],
  options: {
    defaults: { save: "image", format: "png" },
    fields: [
      {
        key: "save",
        label: "Save",
        type: "segmented",
        choices: [
          ["image", "The picture"],
          ["layers", "Each layer"],
          ["both", "Both"],
        ],
      },
      {
        key: "format",
        label: "Picture as",
        type: "segmented",
        choices: [
          ["png", "PNG"],
          ["jpg", "JPG"],
        ],
        when: (o) => o.save !== "layers",
      },
    ],
  },
  about:
    "Opens Photoshop .psd files without Photoshop and saves the picture as PNG or JPG, or each layer as its own PNG at the full canvas size, so they line up when stacked again. 8-bit RGB files work; 16-bit and .psb don't.",
  file: {
    accept: ["image/vnd.adobe.photoshop", "application/x-photoshop", "application/octet-stream"],
    exts: ["psd"],
    reject: "Not a Photoshop file. Pick a .psd.",
    noun: ["PSD", "PSDs"],
    verb: ["Opening", "Open"],
    hint: "Photoshop .psd files.",
    hand: "opened on this phone",
  },
  run(input, o, ctx) {
    return runJob("formats", input, { op: "psd", save: o.save, format: o.format }, ctx.signal);
  },
  examples: [
    { name: "the saved picture comes out as PNG or JPG", input: { files: [] } },
    { name: "edge: layers keep the canvas size so they stack again", input: { files: [] } },
    { name: "invalid: a damaged PSD is refused, never a crash (engine test)", input: { files: [] } },
  ],
};
export default def;
