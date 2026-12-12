import { FORMAT_FIELD, imageTool, type Op, type OutFormat } from "../_lib/imagetool";

const FILTERS: Record<string, Op[]> = {
  vivid: [{ op: "adjust", brightness: 0.02, contrast: 0.15, saturation: 0.45 }],
  warm: [
    { op: "colorize", color: "#ff9a3c", amount: 0.18 },
    { op: "adjust", brightness: 0.02, contrast: 0.05, saturation: 0.1 },
  ],
  cool: [
    { op: "colorize", color: "#3c8dff", amount: 0.16 },
    { op: "adjust", brightness: 0, contrast: 0.05, saturation: 0 },
  ],
  vintage: [
    { op: "sepia", amount: 0.45 },
    { op: "adjust", brightness: 0.04, contrast: -0.12, saturation: -0.1 },
    { op: "vignette", amount: 0.45 },
    { op: "grain", amount: 0.25 },
  ],
  noir: [
    { op: "gray" },
    { op: "adjust", brightness: -0.03, contrast: 0.35, saturation: 0 },
    { op: "vignette", amount: 0.5 },
  ],
  fade: [{ op: "adjust", brightness: 0.06, contrast: -0.3, saturation: -0.25 }],
  dramatic: [
    { op: "adjust", brightness: -0.04, contrast: 0.4, saturation: -0.15 },
    { op: "vignette", amount: 0.6 },
    { op: "sharpen", amount: 0.5 },
  ],
  golden: [
    { op: "duotone", dark: "#2b1d0e", light: "#ffe7b3" },
    { op: "adjust", brightness: 0, contrast: 0.1, saturation: 0 },
  ],
};

type Opt = { filter: string; format: OutFormat };

export default imageTool<Opt>({
  id: "image-filters",
  name: "Image Filters",
  keywords: ["photo filters", "one tap photo looks", "vintage filter", "noir filter"],
  about: "One-tap looks for photos: vivid, warm, cool, vintage, noir, faded, dramatic and golden.",
  suffix: "-filtered",
  options: {
    defaults: { filter: "vivid", format: "same" },
    fields: [
      {
        key: "filter",
        label: "Look",
        type: "select",
        choices: [
          ["vivid", "Vivid"],
          ["warm", "Warm"],
          ["cool", "Cool"],
          ["vintage", "Vintage"],
          ["noir", "Noir"],
          ["fade", "Faded"],
          ["dramatic", "Dramatic"],
          ["golden", "Golden hour"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => (Object.hasOwn(FILTERS, o.filter) ? FILTERS[o.filter]! : FILTERS.vivid!),
});
