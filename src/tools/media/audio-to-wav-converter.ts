import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { audioFiles, checked, done, perFile } from "../_lib/media";

type Opt = { rate: string; bits: "16" | "24"; mono: boolean };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "audio-to-wav-converter",
  name: "Audio to WAV Converter",
  category: "Media",
  template: "file",
  keywords: ["mp3 to wav", "convert to wav", "pcm", "uncompressed audio", "wav 16 bit 44100"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Turn MP3, M4A, OGG or a video's sound into plain WAV, the format editors, samplers and old devices all read. Choose the sample rate and bit depth they expect.",
  file: audioFiles(["Converting", "Convert to WAV"], true),
  options: {
    defaults: { rate: "keep", bits: "16", mono: false },
    fields: [
      {
        key: "rate",
        label: "Sample rate",
        type: "select",
        choices: [
          ["keep", "Keep the original"],
          ["44100", "44.1 kHz (CD)"],
          ["48000", "48 kHz (video)"],
          ["22050", "22.05 kHz"],
          ["16000", "16 kHz (speech)"],
          ["8000", "8 kHz (phone)"],
        ],
      },
      {
        key: "bits",
        label: "Bit depth",
        type: "segmented",
        choices: [
          ["16", "16-bit"],
          ["24", "24-bit"],
        ],
      },
      { key: "mono", label: "Mono", type: "toggle" },
    ],
  },
  async run(input, o, ctx) {
    const codec = o.bits === "24" ? "pcm_s24le" : "pcm_s16le";
    const args = [
      "-i",
      "{in}",
      "-map",
      "0:a:0",
      ...(o.rate !== "keep" ? ["-ar", String(+o.rate)] : []),
      ...(o.mono ? ["-ac", "1"] : []),
      "-c:a",
      codec,
      "{out}",
    ];
    return done(await perFile(input, ctx.signal, () => [{ args, out: "{stem}.wav" }]));
  },
  examples: checked("an MP3 becomes 16-bit WAV", "16 kHz mono for speech recognisers", "a PDF is refused"),
};
export default def;
