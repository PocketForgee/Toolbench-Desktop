import type { OptionField } from "../../core/types";
import { imageTool, pct, type Op } from "../_lib/imagetool";
import { ANCHOR_FIELD, drawText, FONT_FIELD } from "../_lib/textstamp";

export type WatermarkOpt = {
  text: string;
  font: string;
  size: number;
  color: string;
  anchor: string;
  tile: boolean;
  opacity: number;
  angle: number;
};

export const WATERMARK_DEFAULTS: WatermarkOpt = {
  text: "© Asha Verma 2026",
  font: "sans",
  size: 4,
  color: "#ffffff",
  anchor: "br",
  tile: false,
  opacity: 45,
  angle: -30,
};

export const WATERMARK_FIELDS: OptionField[] = [
  { key: "text", label: "Watermark", type: "text" },
  FONT_FIELD,
  { key: "size", label: "Size", type: "slider", min: 1, max: 20 },
  { key: "color", label: "Colour", type: "color" },
  { key: "tile", label: "Repeat across the whole photo", type: "toggle" },
  { ...ANCHOR_FIELD, when: (o) => !o.tile },
  { key: "angle", label: "Tilt", type: "slider", min: -60, max: 60, when: (o) => Boolean(o.tile) },
  { key: "opacity", label: "Opacity", type: "slider", min: 5, max: 100 },
];

export async function watermarkOps(o: WatermarkOpt): Promise<Op[]> {
  const d = await drawText({
    text: o.text,
    font: o.font,
    size: o.size,
    color: o.color,
    outline: "#00000055",
    angle: o.tile ? o.angle : 0,
  });
  return [
    {
      op: "stamp",
      png: d.png,
      anchor: o.anchor,
      width: d.width,
      margin: 0.03,
      opacity: pct(o.opacity, 45),
      ...(o.tile ? { tile: 0.6 } : {}),
    },
  ];
}

export default imageTool<WatermarkOpt>({
  id: "image-watermark",
  name: "Image Watermark",
  keywords: ["watermark photo", "add copyright to image", "protect photos watermark", "tiled watermark"],
  about:
    "Put your name or © line on photos before you share them: in a corner, or repeated at a tilt across the whole picture so it can't be cropped out. Set how see-through it is; it's sized to each photo.",
  suffix: "-wm",
  options: { defaults: WATERMARK_DEFAULTS, fields: WATERMARK_FIELDS },
  ops: watermarkOps,
  checks: [
    "the mark lands in its corner, faded to its opacity (engine test stamp_lands_in_its_corner_at_its_width)",
    "edge: tiling covers the whole photo (engine test)",
    "invalid: an empty watermark is refused before any work",
  ],
});
