import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { AUDIO_EXTS, IMAGE_EXTS, audioStream, checked, done, h264, media, probeAll, seconds } from "../_lib/media";

type Opt = { style: "wave" | "bars" | "spectrum"; shape: "16:9" | "9:16" | "1:1"; color: string };

const SIZES = { "16:9": [1280, 720], "9:16": [720, 1280], "1:1": [1080, 1080] } as const;

export function visualGraph(style: Opt["style"], w: number, h: number, color: string, bg: boolean) {
  const vh = Math.round(h / 3 / 2) * 2;
  const viz =
    style === "bars"
      ? `showfreqs=s=${w}x${vh}:mode=bar:ascale=sqrt:fscale=log:colors=0x${color}:win_size=2048,fps=30`
      : style === "spectrum"
        ? `showspectrum=s=${w}x${vh}:slide=scroll:mode=combined:color=intensity:scale=cbrt:fps=30`
        : `showwaves=s=${w}x${vh}:mode=cline:rate=30:colors=0x${color}:scale=sqrt`;
  const back = bg
    ? `[1:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,format=yuv420p[bg]`
    : `color=c=0x111318:s=${w}x${h}:r=30,format=yuv420p[bg]`;
  return `${back};[0:a:0]${viz},format=rgba[viz];[bg][viz]overlay=x=0:y=(H-h)/2:shortest=1,format=yuv420p[v]`;
}

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "audio-visualizer-video",
  name: "Audio Visualizer Video",
  category: "Media",
  template: "file",
  keywords: [
    "audio to video",
    "podcast video",
    "song visualizer",
    "audiogram",
    "music video from mp3",
    "waveform video",
  ],
  io: { in: "audio", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Make a video from a song or podcast with moving waves or bars, ready for YouTube, Reels or Status. Add a cover picture after the audio to put it behind the animation.",
  file: {
    accept: ["audio/*", "image/*"],
    exts: [...AUDIO_EXTS, ...IMAGE_EXTS],
    reject: "Pick a song or recording, and a picture if you like.",
    noun: ["file", "files"],
    verb: ["Making video", "Make video"],
    hint: "The audio first; a background picture after it, if you want one.",
    hand: "made on this phone",
    many: true,
    ordered: true,
  },
  options: {
    defaults: { style: "wave", shape: "1:1", color: "f5f5f4" },
    fields: [
      {
        key: "style",
        label: "Animation",
        type: "segmented",
        choices: [
          ["wave", "Wave"],
          ["bars", "Bars"],
          ["spectrum", "Spectrum"],
        ],
      },
      {
        key: "shape",
        label: "Shape",
        type: "segmented",
        choices: [
          ["1:1", "Square"],
          ["16:9", "16:9"],
          ["9:16", "9:16"],
        ],
      },
      {
        key: "color",
        label: "Colour",
        type: "chips",
        choices: [
          ["f5f5f4", "White"],
          ["facc15", "Yellow"],
          ["38bdf8", "Sky"],
          ["f472b6", "Pink"],
        ],
        when: (o) => o.style !== "spectrum",
      },
    ],
  },
  async run(input, o, ctx) {
    const [song, pic] = input.files;
    if (!song || input.files.length > 2) throw new ToolError("Pick the audio, and optionally one picture after it.");
    const [p] = await probeAll([song], ctx.signal);
    if (!p || p.probe.error || !audioStream(p.probe))
      throw new ToolError(p?.probe.error ?? "The first file must be the audio.");
    const len = seconds(p.probe);
    if (len > 60 * 60) throw new ToolError("Over an hour: cut it first with Audio Trimmer.");
    const [w, h] = SIZES[o.shape] ?? SIZES["1:1"];
    const color = /^[0-9a-f]{6}$/i.test(o.color) ? o.color : "f5f5f4";
    const graph = visualGraph(o.style, w, h, color, !!pic);
    const args = [
      "-i",
      "{in0}",
      ...(pic ? ["-loop", "1", "-framerate", "30", "-i", "{in1}"] : []),
      "-filter_complex",
      graph,
      "-map",
      "[v]",
      "-map",
      "0:a:0",
      "{v}",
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
    return done(
      await media(input, { args, out: "{stem}-visual.mp4", each: false, duration: len, ...h264(3000) }, ctx.signal),
    );
  },
  examples: checked(
    "a 5 s song makes a 5 s square video",
    "a cover picture goes behind the wave",
    "a picture first is refused",
  ),
};
export default def;
