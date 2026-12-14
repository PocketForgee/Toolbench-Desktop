import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import {
  cacheFile,
  checked,
  done,
  fps,
  h264,
  kbpsFor,
  fmtTime,
  media,
  parseTime,
  timeOr,
  probeAll,
  seconds,
  shownSize,
  videoFiles,
  videoStream,
} from "../_lib/media";
import { textPng } from "../_lib/text-image";

type Opt = {
  text: string;
  place: "top" | "middle" | "bottom";
  from: string;
  to: string;
  size: number;
  color: string;
  back: "box" | "shadow" | "none";
  fade: boolean;
};

const Y = { top: "H*0.08", middle: "(H-h)/2", bottom: "H-h-H*0.08" } as const;

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "add-text-and-titles-to-video",
  name: "Add Text & Titles to Video",
  category: "Media",
  template: "file",
  keywords: ["text on video", "video title", "caption video", "add words to video", "lower third", "intro title"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Put a title, caption or note on a video, at the top, middle or bottom, for the whole video or between two times, with a fade. Any language works, Hindi and emoji included.",
  file: videoFiles(["Adding text", "Add text"]),
  timeline: {
    range: (o) => [timeOr(o.from, 0) ?? 0, timeOr(o.to, null)],
    setRange: (o, start, end, dur) => ({ ...o, from: fmtTime(start), to: end >= dur - 0.05 ? "" : fmtTime(end) }),
  },
  options: {
    defaults: {
      text: "",
      place: "bottom",
      from: "0:00",
      to: "0:03",
      size: 7,
      color: "#ffffff",
      back: "box",
      fade: true,
    },
    fields: [
      { key: "text", label: "Text", type: "text", placeholder: "Goa trip, day 1" },
      {
        key: "place",
        label: "Where",
        type: "segmented",
        choices: [
          ["top", "Top"],
          ["middle", "Middle"],
          ["bottom", "Bottom"],
        ],
      },
      { key: "from", label: "Show from", type: "text", placeholder: "0:00" },
      { key: "to", label: "Until (empty: the end)", type: "text", placeholder: "0:05" },
      { key: "size", label: "Size (% of the height)", type: "slider", min: 3, max: 20, step: 1 },
      { key: "color", label: "Colour", type: "color" },
      {
        key: "back",
        label: "Behind the text",
        type: "segmented",
        choices: [
          ["box", "Dark box"],
          ["shadow", "Shadow"],
          ["none", "Nothing"],
        ],
      },
      { key: "fade", label: "Fade in and out", type: "toggle" },
    ],
  },
  async run(input, o, ctx) {
    const video = input.files[0]!;
    const [p] = await probeAll([video], ctx.signal);
    if (!p || p.probe.error || !videoStream(p.probe)) throw new ToolError(p?.probe.error ?? "No picture in this file.");
    const len = seconds(p.probe);
    const from = parseTime(o.from) ?? 0;
    const to = Math.min(parseTime(o.to) ?? len, len);
    if (to <= from) throw new ToolError("“Until” must come after “Show from”, inside the video.");
    const [w, h] = shownSize(p.probe);
    const size = Math.round((h * Math.max(3, Math.min(20, +o.size || 7))) / 100);
    const color = /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : "#ffffff";
    const t = await textPng(o.text, { size, color, back: o.back, bold: true, width: w * 0.86, align: "center" });
    const png = await cacheFile("title.png", t.png, "image/png");
    const d = to - from;
    const f = o.fade ? Math.min(0.5, d / 4) : 0;
    const fades = f ? `,fade=t=in:st=0:d=${f}:alpha=1,fade=t=out:st=${(d - f).toFixed(3)}:d=${f}:alpha=1` : "";
    const graph = `[1:v]format=rgba${fades},setpts=PTS+${from}/TB[t];[0:v:0][t]overlay=x=(W-w)/2:y=${Y[o.place] ?? Y.bottom}:eof_action=pass,format=yuv420p[v]`;
    const args = [
      "-i",
      "{in0}",
      "-loop",
      "1",
      "-t",
      d.toFixed(3),
      "-framerate",
      String(Math.round(fps(videoStream(p.probe)?.avg_frame_rate) ?? 30)),
      "-i",
      "{in1}",
      "-filter_complex",
      graph,
      "-map",
      "[v]",
      "-map",
      "0:a:0?",
      "{v}",
      "-c:a",
      "copy",
      "-movflags",
      "+faststart",
      "{out}",
    ];
    return done(
      await media(
        { files: [video, png], onFile: input.onFile },
        { args, out: "{stem}-titled.mp4", each: false, duration: len, ...h264(kbpsFor(w, h, 30)) },
        ctx.signal,
      ),
    );
  },
  examples: checked(
    "a title for the first 3 s with a fade",
    "Hindi text draws with the system's fonts",
    "empty text is refused",
  ),
};
export default def;
