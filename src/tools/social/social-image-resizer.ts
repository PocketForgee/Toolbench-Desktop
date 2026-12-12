import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { ToolError } from "../../core/types";
import { int } from "../_lib/random";
import { CANVAS_DEFAULTS, CANVAS_FIELDS, canvasExamples, fitTo, PHOTOS, type CanvasOpt } from "../_lib/social-image";

const SIZES: Record<string, [w: number, h: number, label: string]> = {
  "ig-square": [1080, 1080, "Instagram post, square"],
  "ig-portrait": [1080, 1350, "Instagram post, portrait 4:5"],
  "ig-story": [1080, 1920, "Story, Reels, TikTok, Shorts"],
  "fb-post": [1200, 630, "Facebook post / link image"],
  "fb-cover": [1640, 624, "Facebook page cover"],
  "x-post": [1600, 900, "X post"],
  "x-header": [1500, 500, "X header"],
  "li-post": [1200, 627, "LinkedIn post"],
  "li-banner": [1584, 396, "LinkedIn banner"],
  "yt-thumb": [1280, 720, "YouTube thumbnail"],
  "yt-banner": [2560, 1440, "YouTube banner"],
  pin: [1000, 1500, "Pinterest pin"],
  "wa-dp": [640, 640, "WhatsApp profile photo"],
  og: [1200, 630, "Website link preview (Open Graph)"],
};

type Opt = CanvasOpt & { size: string; width: number; height: number };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "social-image-resizer",
  name: "Social Image Resizer",
  category: "Social",
  template: "file",
  keywords: [
    "resize for social media",
    "social media image size",
    "instagram size",
    "facebook cover size",
    "pinterest size",
    "image for whatsapp dp",
  ],
  io: { in: "image[]", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "Makes photos the exact size each network wants (Instagram, Facebook, X, LinkedIn, YouTube, Pinterest, WhatsApp) or any size you type: crop to fill, or keep the whole photo on blurred sides or a color.",
  file: PHOTOS,
  options: {
    defaults: { ...CANVAS_DEFAULTS, size: "ig-square", width: 1080, height: 1080 },
    fields: [
      {
        key: "size",
        label: "Size",
        type: "select",
        choices: [
          ...Object.entries(SIZES).map(([k, [w, h, l]]) => [k, `${l} · ${w}×${h}`] as [string, string]),
          ["custom", "Custom size"],
        ],
      },
      {
        key: "width",
        label: "Width",
        type: "number",
        min: 16,
        max: 8192,
        unit: "px",
        when: (o) => o.size === "custom",
      },
      {
        key: "height",
        label: "Height",
        type: "number",
        min: 16,
        max: 8192,
        unit: "px",
        when: (o) => o.size === "custom",
      },
      ...CANVAS_FIELDS,
    ],
  },
  run(input, o, ctx) {
    const preset = Object.hasOwn(SIZES, o.size) ? SIZES[o.size] : undefined;
    if (!preset && o.size !== "custom") throw new ToolError("Pick a size.");
    const [w, h] = preset ?? [int(o.width, 16, 8192, 1080), int(o.height, 16, 8192, 1080)];
    return fitTo(input, w, h, o, ctx.signal);
  },
  examples: canvasExamples(1080, 1080),
};
export default def;
