import { ToolError } from "../../core/types";
import { pct1 } from "../../templates/stagebox";
import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { left: number; top: number; right: number; bottom: number; format: OutFormat };

export default imageTool<Opt>({
  id: "image-cropper",
  name: "Image Cropper",
  keywords: ["crop image", "trim photo edges", "cut picture", "crop borders"],
  about:
    "Crop pictures: drag the box on the preview, or take a percentage off each edge. Works the same on every photo in a batch.",
  suffix: "-cropped",
  options: {
    defaults: { left: 10, top: 10, right: 10, bottom: 10, format: "same" },
    fields: [
      { key: "left", label: "Off the left", type: "slider", min: 0, max: 95 },
      { key: "right", label: "Off the right", type: "slider", min: 0, max: 95 },
      { key: "top", label: "Off the top", type: "slider", min: 0, max: 95 },
      { key: "bottom", label: "Off the bottom", type: "slider", min: 0, max: 95 },
      FORMAT_FIELD,
    ],
  },
  stage: {
    box: (o) => ({ x: o.left / 100, y: o.top / 100, w: 1 - (o.left + o.right) / 100, h: 1 - (o.top + o.bottom) / 100 }),
    set: (o, r) => ({
      ...o,
      left: pct1(r.x),
      top: pct1(r.y),
      right: pct1(1 - r.x - r.w),
      bottom: pct1(1 - r.y - r.h),
    }),
  },
  ops: (o) => {
    const w = 1 - (o.left + o.right) / 100;
    const h = 1 - (o.top + o.bottom) / 100;
    if (w < 0.01 || h < 0.01) throw new ToolError("Nothing would be left: take less off the edges.");
    return [{ op: "crop", x: o.left / 100, y: o.top / 100, w, h }];
  },
});
