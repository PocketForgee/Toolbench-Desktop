import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { checked, done, kbpsFor, perFile, shownSize, videoJob } from "../_lib/media";

type Opt = { loops: number };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "gif-to-mp4",
  name: "GIF to MP4",
  category: "Media",
  template: "file",
  keywords: ["gif to mp4", "gif to video", "convert gif", "share gif on instagram", "gif to whatsapp video"],
  io: { in: "image[]", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Turn an animated GIF into an MP4, often a tenth of the size, and the format Instagram, WhatsApp Status and most apps want. Repeat it a few times for apps that don't loop video.",
  file: {
    accept: ["image/gif"],
    exts: ["gif"],
    reject: "Not a GIF. Pick an animated .gif.",
    noun: ["GIF", "GIFs"],
    verb: ["Converting", "Make MP4"],
    hint: "Animated GIFs.",
    hand: "done on this phone, nothing uploaded",
    many: true,
  },
  options: {
    defaults: { loops: 1 },
    fields: [
      {
        key: "loops",
        label: "Play it",
        type: "chips",
        choices: [
          [1, "Once"],
          [3, "3 times"],
          [5, "5 times"],
          [10, "10 times"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const n = Math.max(1, Math.min(10, +o.loops || 1));
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const [w, h] = shownSize(p);
        return [
          videoJob({
            pre: n > 1 ? ["-stream_loop", String(n - 1)] : [],
            filters: ["format=yuv420p"],
            audio: "none",
            kbps: kbpsFor(w, h, 15) * 2,
            out: "{stem}.mp4",
          }),
        ];
      }),
    );
  },
  examples: checked("a 2 s GIF becomes a 2 s MP4", "3 times makes it 6 s", "a PNG is refused"),
};
export default def;
