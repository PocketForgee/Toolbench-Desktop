import { ToolError, type FileJob, type FileRef, type FileResult, type ToolDef } from "../../core/types";
import {
  IMAGE_EXTS,
  VIDEO_EXTS,
  cacheFile,
  checked,
  done,
  fps,
  h264,
  kbpsFor,
  media,
  probeAll,
  seconds,
  shownSize,
  videoStream,
} from "../_lib/media";
import { textPng } from "../_lib/text-image";

type Opt = { kind: "text" | "logo"; text: string; place: string; size: number; opacity: number };

const PLACE: Record<string, string> = {
  tl: "M:M",
  tr: "W-w-M:M",
  bl: "M:H-h-M",
  br: "W-w-M:H-h-M",
  c: "(W-w)/2:(H-h)/2",
};

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "video-watermark",
  name: "Video Watermark",
  category: "Media",
  template: "file",
  keywords: ["watermark video", "logo on video", "brand video", "copyright text video", "channel name overlay"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Put your name, handle or logo in a corner of a video so it stays yours when shared. Text is typed here; a logo is a picture you pick after the video, ideally a PNG with a see-through background.",
  file: {
    accept: ["video/*", "image/*"],
    exts: [...VIDEO_EXTS, ...IMAGE_EXTS],
    reject: "Pick a video, and a logo picture if you want one.",
    noun: ["file", "files"],
    verb: ["Watermarking", "Add watermark"],
    hint: "The video first; for a logo, the picture after it.",
    hand: "done on this phone, nothing uploaded",
    many: true,
    ordered: true,
  },
  stage: {
    box: (o, aspect) => {
      const h = o.size / 100;
      const w = Math.min(0.9, (o.kind === "text" ? Math.max(2, o.text.length) * 0.55 * h : h) / aspect);
      const m = 0.03;
      const mx = m / aspect;
      const x = o.place === "c" ? (1 - w) / 2 : o.place.endsWith("l") ? mx : 1 - w - mx;
      const y = o.place === "c" ? (1 - h) / 2 : o.place.startsWith("t") ? m : 1 - h - m;
      return { x, y, w, h };
    },
    // Dropped anywhere, it snaps to the nearest of the five places; a corner drag sets the size.
    set: (o, r) => {
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      const place =
        Math.abs(cx - 0.5) < 0.17 && Math.abs(cy - 0.5) < 0.17 ? "c" : `${cy < 0.5 ? "t" : "b"}${cx < 0.5 ? "l" : "r"}`;
      return { ...o, place, size: Math.max(2, Math.min(30, Math.round(r.h * 100))) };
    },
  },
  options: {
    defaults: { kind: "text", text: "@myname", place: "br", size: 5, opacity: 70 },
    fields: [
      {
        key: "kind",
        label: "Watermark",
        type: "segmented",
        choices: [
          ["text", "Text"],
          ["logo", "Logo picture"],
        ],
      },
      { key: "text", label: "Text", type: "text", when: (o) => o.kind === "text" },
      {
        key: "place",
        label: "Where",
        type: "segmented",
        choices: [
          ["tl", "↖"],
          ["tr", "↗"],
          ["c", "Middle"],
          ["bl", "↙"],
          ["br", "↘"],
        ],
      },
      { key: "size", label: "Size (% of the video's height)", type: "slider", min: 2, max: 30, step: 1 },
      { key: "opacity", label: "Opacity (%)", type: "slider", min: 10, max: 100, step: 5 },
    ],
  },
  async run(input, o, ctx) {
    const [video, logo] = input.files;
    if (!video) throw new ToolError("Pick a video.");
    if (o.kind === "logo" && (!logo || input.files.length !== 2))
      throw new ToolError("Pick the video, then the logo picture.");
    const [p] = await probeAll([video], ctx.signal);
    if (!p || p.probe.error || !videoStream(p.probe))
      throw new ToolError(p?.probe.error ?? "The first file must be the video.");
    const [w, h] = shownSize(p.probe);
    const mark = Math.max(8, Math.round((h * Math.max(2, Math.min(30, +o.size || 5))) / 100));
    let art: FileRef;
    let scale: string;
    if (o.kind === "logo") {
      art = logo!;
      scale = `scale=-2:${mark}`;
    } else {
      const t = await textPng(o.text, {
        size: mark,
        color: "#ffffff",
        back: "shadow",
        bold: true,
        width: w * 0.9,
        align: "left",
      });
      art = await cacheFile("watermark.png", t.png, "image/png");
      scale = "null";
    }
    const a = Math.max(0.1, Math.min(1, (+o.opacity || 70) / 100));
    const m = Math.round(h * 0.03);
    const xy = (PLACE[o.place] ?? PLACE.br!).replaceAll("M", String(m));
    const graph = `[1:v]${scale},format=rgba,colorchannelmixer=aa=${a}[wm];[0:v:0][wm]overlay=${xy},format=yuv420p[v]`;
    const args = [
      "-i",
      "{in0}",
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
        { files: [video, art], onFile: input.onFile },
        { args, out: "{stem}-watermarked.mp4", each: false, duration: seconds(p.probe), ...h264(kbpsFor(w, h, rate)) },
        ctx.signal,
      ),
    );
  },
  examples: checked(
    "a logo in the bottom-right corner at 70%",
    "text is drawn in the app's own fonts",
    "logo chosen without a picture is refused",
  ),
};
export default def;
