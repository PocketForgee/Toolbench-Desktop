import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { FORMAT_FIELD, audioFiles, audioJob, checked, done, perFile } from "../_lib/media";

type Opt = { preset: string; bass: number; low: number; mid: number; high: number; treble: number; format: string };

const BANDS = [
  ["bass", 60, 1.0],
  ["low", 250, 1.0],
  ["mid", 1000, 1.0],
  ["high", 4000, 1.0],
  ["treble", 12000, 0.8],
] as const;

export const PRESETS: Record<string, [number, number, number, number, number]> = {
  bass: [8, 4, 0, 0, 0],
  voice: [-6, -2, 3, 4, 0],
  treble: [0, 0, 0, 3, 7],
  loudness: [6, 2, 0, 2, 5],
  warm: [3, 2, 0, -2, -4],
};

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "audio-equalizer",
  name: "Audio Equalizer",
  category: "Media",
  template: "file",
  keywords: ["bass boost", "equalizer", "eq", "treble", "clearer voice", "tone control"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Shape a recording's tone with five bands, bass to treble, or a ready preset: bass boost, clearer voice, brighter treble. Boosts are kept from clipping.",
  file: audioFiles(["Equalizing", "Apply EQ"], true),
  options: {
    defaults: { preset: "bass", bass: 8, low: 4, mid: 0, high: 0, treble: 0, format: "same" },
    fields: [
      {
        key: "preset",
        label: "Preset",
        type: "select",
        choices: [
          ["bass", "Bass boost"],
          ["voice", "Clearer voice"],
          ["treble", "More treble"],
          ["loudness", "Loudness (small speakers)"],
          ["warm", "Warm"],
          ["custom", "My own"],
        ],
      },
      ...BANDS.map(([k, hz]) => ({
        key: k,
        label: `${hz >= 1000 ? hz / 1000 + " kHz" : hz + " Hz"} (dB)`,
        type: "slider" as const,
        min: -12,
        max: 12,
        step: 1,
        when: (o: Record<string, unknown>) => o.preset === "custom",
      })),
      FORMAT_FIELD,
    ],
  },
  async run(input, o, ctx) {
    const gains =
      PRESETS[o.preset] ?? [o.bass, o.low, o.mid, o.high, o.treble].map((g) => Math.max(-12, Math.min(12, +g || 0)));
    const fx = BANDS.map(([, hz, w], i) => [hz, w, gains[i] ?? 0] as const)
      .filter(([, , g]) => g)
      .map(([hz, w, g]) => `equalizer=f=${hz}:t=o:w=${w}:g=${g}`);
    // Headroom for boosts, so the loudest band can't clip.
    const peak = Math.max(0, ...gains);
    if (peak) fx.unshift(`volume=-${peak / 2}dB`);
    return done(await perFile(input, ctx.signal, (f) => [audioJob(f, o.format, "eq", fx.length ? fx : ["anull"])]));
  },
  examples: checked("bass boost lifts 60 Hz", "all bands at 0 keeps the sound as it was", "an image is refused"),
};
export default def;
