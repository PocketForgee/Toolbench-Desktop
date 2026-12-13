import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { AUDIO_CHOICES, AUDIO_FORMATS, audioFiles, checked, done, perFile, type AudioFormat } from "../_lib/media";

type Opt = { to: AudioFormat; quality: "small" | "good" | "best" };

const BITRATE = { small: [96, 64], good: [192, 128], best: [320, 192] } as const;

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "audio-converter-mp3-m4a-ogg-flac",
  name: "Audio Converter (MP3/M4A/OGG/FLAC)",
  category: "Media",
  template: "file",
  keywords: ["convert audio", "m4a to mp3", "flac to mp3", "ogg to mp3", "wav to mp3", "opus converter"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Convert recordings and songs between MP3, M4A, OGG, Opus, FLAC and WAV. Titles and artists are carried over. FLAC and WAV are lossless; the others are smaller.",
  file: audioFiles(["Converting", "Convert"], true),
  options: {
    defaults: { to: "mp3", quality: "good" },
    fields: [
      { key: "to", label: "Convert to", type: "select", choices: AUDIO_CHOICES },
      {
        key: "quality",
        label: "Quality",
        type: "segmented",
        choices: [
          ["small", "Small file"],
          ["good", "Good"],
          ["best", "Best"],
        ],
        when: (o) => !["flac", "wav"].includes(String(o.to)),
      },
    ],
  },
  async run(input, o, ctx) {
    const F = AUDIO_FORMATS[o.to] ?? AUDIO_FORMATS.mp3;
    const [lossy, opus] = BITRATE[o.quality] ?? BITRATE.good;
    const codec =
      o.to === "mp3"
        ? ["-c:a", "libmp3lame", "-b:a", `${lossy}k`]
        : o.to === "m4a"
          ? ["-c:a", "aac", "-b:a", `${lossy}k`]
          : o.to === "ogg" || o.to === "opus"
            ? ["-c:a", "libopus", "-b:a", `${opus}k`]
            : [...F.args];
    const args = ["-i", "{in}", "-map", "0:a:0", "-map_metadata", "0", ...codec, "{out}"];
    return done(await perFile(input, ctx.signal, () => [{ args, out: `{stem}.${F.ext}` }]));
  },
  examples: checked(
    "an M4A becomes an MP3 with its tags",
    "FLAC ignores the quality choice: it's lossless",
    "a ZIP is refused",
  ),
};
export default def;
