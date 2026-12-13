import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { FORMAT_FIELD, audioFiles, audioJob, checked, done, perFile } from "../_lib/media";

type Opt = { db: number; limit: boolean; format: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "change-audio-volume",
  name: "Change Audio Volume",
  category: "Media",
  template: "file",
  keywords: ["make louder", "increase volume mp3", "reduce volume", "boost audio", "quiet recording"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Make a recording louder or quieter by a set amount. With the limiter on, peaks are held under full scale so boosting doesn't crackle.",
  file: audioFiles(["Changing", "Change volume"], true),
  options: {
    defaults: { db: 6, limit: true, format: "same" },
    fields: [
      {
        key: "db",
        label: "Change by (dB): +6 is about twice as loud",
        type: "slider",
        min: -30,
        max: 30,
        step: 1,
        ends: ["Quieter", "Louder"],
      },
      { key: "limit", label: "Stop peaks from clipping", type: "toggle" },
      FORMAT_FIELD,
    ],
  },
  async run(input, o, ctx) {
    const f = [`volume=${o.db}dB`, ...(o.limit && o.db > 0 ? ["alimiter=limit=0.97"] : [])];
    return done(
      await perFile(input, ctx.signal, (file) => [audioJob(file, o.format, `${o.db > 0 ? "+" : ""}${o.db}dB`, f)]),
    );
  },
  examples: checked("+6 dB doubles the loudness", "−30 dB leaves a whisper", "a text file is refused"),
};
export default def;
