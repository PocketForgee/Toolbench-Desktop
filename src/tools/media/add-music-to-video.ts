import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import {
  AUDIO_EXTS,
  VIDEO_EXTS,
  audioStream,
  checked,
  done,
  media,
  probeAll,
  seconds,
  videoStream,
} from "../_lib/media";

type Opt = { mix: "replace" | "under"; music: number; loop: boolean; fadeOut: boolean };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "add-music-to-video",
  name: "Add Music to Video",
  category: "Media",
  template: "file",
  keywords: ["add music to video", "background music", "song on video", "replace audio", "soundtrack"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Put a song under a video: replace its sound, or play the music quietly under the voices. The music loops if it's shorter and fades out at the end. Pick the video first, then the song.",
  file: {
    accept: ["video/*", "audio/*"],
    exts: [...new Set([...VIDEO_EXTS, ...AUDIO_EXTS])],
    reject: "Pick a video and a song.",
    noun: ["file", "files"],
    verb: ["Mixing", "Add music"],
    hint: "The video first, then the song.",
    hand: "mixed on this phone",
    many: true,
    ordered: true,
  },
  options: {
    defaults: { mix: "under", music: 35, loop: true, fadeOut: true },
    fields: [
      {
        key: "mix",
        label: "Video's own sound",
        type: "segmented",
        choices: [
          ["under", "Keep, music under it"],
          ["replace", "Replace with the music"],
        ],
      },
      { key: "music", label: "Music volume (%)", type: "slider", min: 5, max: 100, step: 5 },
      { key: "loop", label: "Loop the music if it's shorter", type: "toggle" },
      { key: "fadeOut", label: "Fade the music out at the end", type: "toggle" },
    ],
  },
  async run(input, o, ctx) {
    if (input.files.length !== 2) throw new ToolError("Pick two files: the video, then the song.");
    const [pv, pm] = (await probeAll(input.files, ctx.signal)).map((x) => x.probe);
    if (!pv || !videoStream(pv)) throw new ToolError("The first file must be the video.");
    if (!pm || !audioStream(pm) || videoStream(pm)?.codec_name === "h264")
      throw new ToolError("The second file must be the song.");
    const len = seconds(pv);
    const vol = Math.max(0.05, Math.min(1, (+o.music || 35) / 100));
    const fade = o.fadeOut && len > 3 ? `,afade=t=out:st=${(len - 2).toFixed(3)}:d=2` : "";
    const music = `[1:a:0]volume=${vol},atrim=duration=${len.toFixed(3)}${fade}[m]`;
    const keep = o.mix === "under" && !!audioStream(pv);
    const graph = keep ? `${music};[0:a:0][m]amix=inputs=2:duration=first:normalize=0[a]` : music.replace("[m]", "[a]");
    const args = [
      "-i",
      "{in0}",
      ...(o.loop ? ["-stream_loop", "-1"] : []),
      "-i",
      "{in1}",
      "-filter_complex",
      graph,
      "-map",
      "0:v:0",
      "-map",
      "[a]",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-t",
      len.toFixed(3),
      "-movflags",
      "+faststart",
      "{out}",
    ];
    return done(await media(input, { args, out: "{stem}-music.mp4", each: false, duration: len }, ctx.signal));
  },
  examples: checked(
    "a 3 s video with a 5 s song stays 3 s",
    "a 2 s song loops under a longer video",
    "one file is refused",
  ),
};
export default def;
