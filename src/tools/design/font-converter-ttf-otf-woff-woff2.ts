import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, ToolDef } from "../../core/types";

type Opt = { to: "woff2" | "woff" | "sfnt" };

// The work is Rust (crates/engine/src/font.rs): WOFF2 via Brotli, WOFF via zlib; outlines untouched.
const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "font-converter-ttf-otf-woff-woff2",
  name: "Font Converter (TTF/OTF/WOFF/WOFF2)",
  category: "Design",
  template: "file",
  keywords: ["ttf to woff2", "woff2 to ttf", "font converter", "otf to woff", "web font", "convert font"],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Turns TTF and OTF fonts into WOFF2 or WOFF for websites, and web fonts back into TTF or OTF to install. Letter shapes and hinting stay exactly as they are. Check the font's licence allows it.",
  file: {
    accept: ["font/ttf", "font/otf", "font/woff", "font/woff2", "application/octet-stream", "application/font-woff"],
    exts: ["ttf", "otf", "woff", "woff2"],
    reject: "Not a font. Pick TTF, OTF, WOFF or WOFF2.",
    noun: ["font", "fonts"],
    verb: ["Converting", "Convert"],
    hint: "TTF, OTF, WOFF or WOFF2. Pick as many as you like.",
    hand: "converted on this phone",
  },
  options: {
    defaults: { to: "woff2" },
    fields: [
      {
        key: "to",
        label: "Make",
        type: "segmented",
        choices: [
          ["woff2", "WOFF2 (web)"],
          ["woff", "WOFF"],
          ["sfnt", "TTF / OTF"],
        ],
      },
    ],
  },
  run(input, o, ctx) {
    return runJob("font-converter", input, { to: o.to === "woff" || o.to === "sfnt" ? o.to : "woff2" }, ctx.signal);
  },
  examples: [
    {
      name: "real WOFF2 (Inter, Caveat) to TTF, WOFF and WOFF2 and back gives the same font (engine test real_woff2_rebuilds_and_round_trips_through_every_format)",
      input: { files: [] },
    },
    { name: "edge: WOFF2 is under half the TTF's size (engine test)", input: { files: [] } },
    {
      name: "invalid: a text file or a font collection is refused (engine test junk_and_collections_are_refused)",
      input: { files: [] },
    },
  ],
};
export default def;
