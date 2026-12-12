import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { left: number; top: number; right: number; bottom: number; format: OutFormat };

export default imageTool<Opt>({
  id: "image-cropper",
  name: "Image Cropper",
  keywords: ["crop image", "trim photo edges", "cut picture", "crop borders"],
  about: "Trim pictures by taking a percentage off each edge. Works the same on every photo in a batch.",
  suffix: "-cropped",
  options: {
    defaults: { left: 10, top: 10, right: 10, bottom: 10, format: "same" },
    fields: [
      { key: "left", label: "Off the left", type: "slider", min: 0, max: 49 },
      { key: "right", label: "Off the right", type: "slider", min: 0, max: 49 },
      { key: "top", label: "Off the top", type: "slider", min: 0, max: 49 },
      { key: "bottom", label: "Off the bottom", type: "slider", min: 0, max: 49 },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [
    { op: "crop", x: o.left / 100, y: o.top / 100, w: 1 - (o.left + o.right) / 100, h: 1 - (o.top + o.bottom) / 100 },
  ],
});
