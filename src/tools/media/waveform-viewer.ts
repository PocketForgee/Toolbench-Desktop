import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { audioFiles, checked, done, perFile } from "../_lib/media";

type Opt = { size: string; color: string; split: boolean };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "waveform-viewer",
  name: "Waveform Viewer",
  category: "Media",
  template: "file",
  keywords: ["waveform", "audio wave image", "sound wave picture", "see audio", "podcast waveform"],
  io: { in: "audio", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "Draw a recording's waveform as a picture: see where it's loud, quiet or silent at a glance, or use it as artwork for a podcast or song post.",
  file: audioFiles(["Drawing", "Draw waveform"], true),
  options: {
    defaults: { size: "1600x400", color: "1f2937", split: false },
    fields: [
      {
        key: "size",
        label: "Picture size",
        type: "segmented",
        choices: [
          ["1600x400", "Wide"],
          ["1200x600", "Tall"],
          ["1080x1080", "Square"],
        ],
      },
      {
        key: "color",
        label: "Colour",
        type: "chips",
        choices: [
          ["1f2937", "Ink"],
          ["2563eb", "Blue"],
          ["dc2626", "Red"],
          ["16a34a", "Green"],
        ],
      },
      { key: "split", label: "Left and right separately", type: "toggle" },
    ],
  },
  async run(input, o, ctx) {
    const size = /^\d+x\d+$/.test(o.size) ? o.size : "1600x400";
    const color = /^[0-9a-f]{6}$/i.test(o.color) ? o.color : "1f2937";
    const graph = `[0:a:0]${o.split ? "" : "aformat=channel_layouts=mono,"}showwavespic=s=${size}:colors=0x${color}:split_channels=${o.split ? 1 : 0}:filter=peak`;
    return done(
      await perFile(input, ctx.signal, () => [
        { args: ["-i", "{in}", "-filter_complex", graph, "-frames:v", "1", "{out}"], out: "{stem}-waveform.png" },
      ]),
    );
  },
  examples: checked("a 1600×400 PNG of a song", "split shows left and right", "a document is refused"),
};
export default def;
