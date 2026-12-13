import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { FORMAT_FIELD, atempo, audioFiles, audioJob, checked, done, perFile, sampleRate } from "../_lib/media";

type Opt = { semitones: number; format: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "pitch-shifter",
  name: "Pitch Shifter",
  category: "Media",
  template: "file",
  keywords: ["change key", "transpose song", "pitch up", "pitch down", "semitones", "karaoke key"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Move a song up or down in key by semitones while keeping its speed, so you can sing or play along in your range. Shifts beyond about 5 semitones start to sound artificial.",
  file: audioFiles(["Shifting", "Shift pitch"], true),
  options: {
    defaults: { semitones: -2, format: "same" },
    fields: [
      {
        key: "semitones",
        label: "Semitones (12 is an octave)",
        type: "slider",
        min: -12,
        max: 12,
        step: 1,
        ends: ["Lower", "Higher"],
      },
      FORMAT_FIELD,
    ],
  },
  async run(input, o, ctx) {
    const n = Math.round(+o.semitones);
    if (!n || Math.abs(n) > 12) throw new ToolError("Pick a shift from −12 to +12 semitones, not 0.");
    const k = 2 ** (n / 12);
    return done(
      await perFile(input, ctx.signal, (f, p) => {
        const sr = sampleRate(p);
        // Raise the pitch by playing faster, then stretch back to the original length.
        return [
          audioJob(f, o.format, `${n > 0 ? "+" : ""}${n}st`, [
            `asetrate=${Math.round(sr * k)}`,
            `aresample=${sr}`,
            ...atempo(1 / k),
          ]),
        ];
      }),
    );
  },
  examples: checked("+12 doubles a 440 Hz tone to 880 Hz, same length", "−12 halves it", "0 semitones is refused"),
};
export default def;
