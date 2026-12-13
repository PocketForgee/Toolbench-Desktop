import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import {
  VIDEO_EXTS,
  cacheFile,
  checked,
  done,
  fps,
  h264,
  kbpsFor,
  media,
  probeAll,
  readRef,
  seconds,
  shownSize,
  videoStream,
} from "../_lib/media";
import { readCues, type Cue } from "../_lib/subtitles";
import { textPng } from "../_lib/text-image";

type Opt = { size: number; place: "bottom" | "top"; back: "box" | "shadow"; color: string };

/** Cue text without markup: <i>, <b>, <font>, {\an8} and VTT voice tags. */
export const plain = (t: string) =>
  t
    .replace(/<[^>]+>/g, "")
    .replace(/\{\\[^}]*\}/g, "")
    .trim();

/** An ffconcat list: blank between cues, each cue held for its time (the last entry repeats, as ffconcat needs). */
export function concatList(cues: Cue[], blank: string, pngs: string[], end: number) {
  const q = (p: string) => `'${p.replace(/'/g, "'\\''")}'`;
  const lines = ["ffconcat version 1.0"];
  let t = 0;
  let last = blank;
  cues.forEach((c, i) => {
    const s = Math.max(c.start / 1000, t);
    const e = Math.min(c.end / 1000, end);
    if (e <= s) return;
    if (s > t) lines.push(`file ${q(blank)}`, `duration ${(s - t).toFixed(3)}`);
    lines.push(`file ${q(pngs[i]!)}`, `duration ${(e - s).toFixed(3)}`);
    last = pngs[i]!;
    t = e;
  });
  if (t < end) {
    lines.push(`file ${q(blank)}`, `duration ${(end - t).toFixed(3)}`);
    last = blank;
  }
  lines.push(`file ${q(last)}`);
  return lines.join("\n") + "\n";
}

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "burn-subtitles-into-video",
  name: "Burn Subtitles into Video",
  category: "Media",
  template: "file",
  keywords: ["hardcode subtitles", "burn srt", "captions on video", "permanent subtitles", "subtitles for instagram"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Draw an SRT or VTT subtitle file onto a video for good, so the captions show everywhere, even on Instagram and WhatsApp, which ignore subtitle files. Any language the phone can show works.",
  file: {
    accept: ["video/*", ".srt", ".vtt", "text/*"],
    exts: [...VIDEO_EXTS, "srt", "vtt"],
    reject: "Pick a video and its .srt or .vtt subtitles.",
    noun: ["file", "files"],
    verb: ["Burning subtitles", "Burn in"],
    hint: "The video, then its .srt or .vtt file.",
    hand: "done on this phone, nothing uploaded",
    many: true,
    ordered: true,
  },
  options: {
    defaults: { size: 5, place: "bottom", back: "box", color: "#ffffff" },
    fields: [
      { key: "size", label: "Text size (% of the height)", type: "slider", min: 3, max: 10, step: 0.5 },
      {
        key: "place",
        label: "Where",
        type: "segmented",
        choices: [
          ["bottom", "Bottom"],
          ["top", "Top"],
        ],
      },
      {
        key: "back",
        label: "Behind the text",
        type: "segmented",
        choices: [
          ["box", "Dark box"],
          ["shadow", "Shadow"],
        ],
      },
      { key: "color", label: "Colour", type: "color" },
    ],
  },
  async run(input, o, ctx) {
    const video = input.files.find((f) => !/\.(srt|vtt)$/i.test(f.name));
    const subs = input.files.find((f) => /\.(srt|vtt)$/i.test(f.name));
    if (!video || !subs || input.files.length !== 2) throw new ToolError("Pick one video and one .srt or .vtt file.");
    if (subs.size > 5 << 20) throw new ToolError("That subtitle file is over 5 MB.");
    const cues = readCues(new TextDecoder().decode(await readRef(subs)));
    if (!cues.length) throw new ToolError("No subtitles found in that file.");
    if (cues.length > 3000) throw new ToolError("Over 3000 subtitles: split the video first.");
    const [p] = await probeAll([video], ctx.signal);
    if (!p || p.probe.error || !videoStream(p.probe))
      throw new ToolError(p?.probe.error ?? "No picture in that video.");
    const len = seconds(p.probe);
    const [w, h] = shownSize(p.probe);
    const size = Math.round((h * Math.max(3, Math.min(10, +o.size || 5))) / 100);
    const color = /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : "#ffffff";
    // Every PNG has one size, so FFmpeg never has to rebuild the filter graph mid-video.
    const fixed = { w: w & ~1, h: Math.min(h, Math.round(size * 1.25 * 3 + size * 1.2)) & ~1 };
    const style = { size, color, back: o.back, bold: true, width: w * 0.88, align: "center" as const, fixed };
    const blank = await cacheFile("blank.png", (await textPng("", style)).png, "image/png");
    const pngs: string[] = [];
    for (const [i, c] of cues.entries()) {
      if (ctx.signal.aborted) throw new DOMException("Cancelled", "AbortError");
      pngs.push((await cacheFile(`cue${i}.png`, (await textPng(plain(c.text) || " ", style)).png, "image/png")).path!);
      ctx.progress?.((i + 1) / cues.length / 5, "Drawing subtitles");
    }
    const list = await cacheFile(
      "subs.ffconcat",
      new TextEncoder().encode(concatList(cues, blank.path!, pngs, len)),
      "text/plain",
    );
    const y = o.place === "top" ? "H*0.05" : "H-h-H*0.05";
    const graph = `[1:v]format=rgba[s];[0:v:0][s]overlay=x=(W-w)/2:y=${y}:eof_action=repeat,format=yuv420p[v]`;
    const args = [
      "-i",
      "{in0}",
      "-f",
      "concat",
      "-safe",
      "0",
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
    const rate = fps(videoStream(p.probe)?.avg_frame_rate) ?? 30;
    return done(
      await media(
        { files: [video, list], onFile: input.onFile },
        { args, out: "{stem}-subtitled.mp4", each: false, duration: len, ...h264(kbpsFor(w, h, rate)) },
        ctx.signal,
      ),
    );
  },
  examples: checked(
    "two cues show at their times",
    "markup like <i> is dropped",
    "a video without subtitles is refused",
  ),
};
export default def;
