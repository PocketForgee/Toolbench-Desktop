import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { FORMAT_FIELD, atempo, audioFiles, audioJob, checked, done, perFile, sampleRate } from "../_lib/media";

type Opt = { speed: number; pitch: "keep" | "follow"; format: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "change-audio-speed",
  name: "Change Audio Speed",
  category: "Media",
  template: "file",
  keywords: ["speed up audio", "slow down song", "playback speed", "nightcore", "slowed audio", "1.5x lecture"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Play a recording faster or slower and save it that way: a lecture at 1.5×, or a song slowed down. Keep the voice's pitch, or let it rise and fall like a record.",
  file: audioFiles(["Changing speed", "Change speed"], true),
  options: {
    defaults: { speed: 1.25, pitch: "keep", format: "same" },
    fields: [
      { key: "speed", label: "Speed (×)", type: "slider", min: 0.25, max: 4, step: 0.05, ends: ["Slower", "Faster"] },
      {
        key: "pitch",
        label: "Pitch",
        type: "segmented",
        choices: [
          ["keep", "Keep the voice"],
          ["follow", "Rise and fall (record)"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  async run(input, o, ctx) {
    const s = +o.speed;
    if (!(s >= 0.25 && s <= 4)) throw new ToolError("Pick a speed between 0.25× and 4×.");
    return done(
      await perFile(input, ctx.signal, (f, p) => {
        const sr = sampleRate(p);
        const fx = o.pitch === "follow" ? [`asetrate=${Math.round(sr * s)}`, `aresample=${sr}`] : atempo(s);
        return [audioJob(f, o.format, `${s}x`, fx)];
      }),
    );
  },
  examples: checked(
    "1.5× halves a minute's lecture to 40 s",
    "0.25× chains tempo steps (below atempo's 0.5)",
    "speed 0 is refused",
  ),
};
export default def;
