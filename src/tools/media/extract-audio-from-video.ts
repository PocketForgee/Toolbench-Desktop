import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import {
  AUDIO_CHOICES,
  AUDIO_FORMATS,
  audioStream,
  checked,
  done,
  perFile,
  videoFiles,
  type AudioFormat,
} from "../_lib/media";

type Opt = { to: "original" | AudioFormat };

/** The audio's own codec, copied without re-encoding, needs a container that holds it. */
const COPY: Record<string, string> = { aac: "m4a", mp3: "mp3", opus: "opus", vorbis: "ogg", flac: "flac", alac: "m4a" };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "extract-audio-from-video",
  name: "Extract Audio from Video",
  category: "Media",
  template: "file",
  keywords: ["get audio from video", "save sound from video", "video soundtrack", "rip audio", "mp4 to m4a"],
  io: { in: "video", out: "audio" },
  platforms: ["windows", "android"],
  about:
    'Save a video\'s sound as its own file. "As it is" copies the sound exactly, instantly and with no quality loss; or convert it to MP3, M4A, FLAC or WAV.',
  file: videoFiles(["Extracting", "Extract audio"], true),
  options: {
    defaults: { to: "original" },
    fields: [
      {
        key: "to",
        label: "Save as",
        type: "select",
        choices: [["original", "As it is (no quality loss)"], ...AUDIO_CHOICES],
      },
    ],
  },
  async run(input, o, ctx) {
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const a = audioStream(p);
        if (!a) throw new ToolError("This video has no sound.");
        if (o.to === "original") {
          const ext = COPY[a.codec_name ?? ""];
          if (ext)
            return [
              {
                args: ["-i", "{in}", "-map", "0:a:0", "-map_metadata", "0", "-c:a", "copy", "{out}"],
                out: `{stem}.${ext}`,
              },
            ];
        }
        const F = AUDIO_FORMATS[o.to === "original" ? "m4a" : o.to] ?? AUDIO_FORMATS.m4a;
        return [
          { args: ["-i", "{in}", "-map", "0:a:0", "-map_metadata", "0", ...F.args, "{out}"], out: `{stem}.${F.ext}` },
        ];
      }),
    );
  },
  examples: checked(
    "an MP4's AAC sound is copied into an M4A",
    "a sound in a codec M4A can't hold is converted instead",
    "a silent video says it has no sound",
  ),
};
export default def;
