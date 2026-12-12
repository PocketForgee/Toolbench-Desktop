import { own } from "../_lib/graphic";
import { imageTool } from "../_lib/imagetool";

type Opt = { preset: string; w: number; h: number; kb: number };

/** Common sizes from recent exam notices. Every notice sets its own: always check yours. */
const PRESETS: Record<string, [label: string, w: number, h: number, kb: number]> = {
  photo200: ["Photo 200 × 230 px, under 50 KB (banking exams)", 200, 230, 50],
  sign140: ["Signature 140 × 60 px, under 20 KB (banking exams)", 140, 60, 20],
  photo35: ["Photo 3.5 × 4.5 cm (276 × 354 px), under 50 KB", 276, 354, 50],
  sign4x2: ["Signature 4 × 2 cm (315 × 157 px), under 20 KB", 315, 157, 20],
  photo100: ["Photo 100 × 120 px, under 20 KB", 100, 120, 20],
  thumb: ["Thumb impression 240 × 240 px, under 50 KB", 240, 240, 50],
  custom: ["My own size", 0, 0, 0],
};

export default imageTool<Opt>({
  id: "exam-form-photo-and-signature-resizer",
  name: "Exam Form Photo & Signature Resizer",
  keywords: ["exam photo resize", "signature resize 20kb", "photo for online form", "ssc ibps photo size"],
  about:
    "Resize a photo or signature to what an online exam or job form asks for: exact pixel size and under the KB limit, as a JPG. Presets cover common sizes, but every notice sets its own, so check yours and use My own size if it differs. If a form also has a minimum size, pick a higher KB limit that is still inside the range.",
  suffix: "-form",
  options: {
    defaults: { preset: "photo200", w: 200, h: 230, kb: 50 },
    fields: [
      { key: "preset", label: "Size", type: "select", choices: Object.entries(PRESETS).map(([k, v]) => [k, v[0]]) },
      { key: "w", label: "Width", type: "number", min: 20, max: 2000, unit: "px", when: (o) => o.preset === "custom" },
      { key: "h", label: "Height", type: "number", min: 20, max: 2000, unit: "px", when: (o) => o.preset === "custom" },
      {
        key: "kb",
        label: "At most",
        type: "number",
        min: 5,
        max: 2000,
        unit: "KB",
        when: (o) => o.preset === "custom",
      },
    ],
  },
  ops: (o) => {
    const [, pw, ph] = own(PRESETS, o.preset) ?? PRESETS.photo200!;
    const [w, h] = o.preset === "custom" ? [o.w, o.h] : [pw, ph];
    return [
      { op: "ratio", w, h },
      { op: "resize", width: w, height: h, fit: "exact", enlarge: true },
    ];
  },
  encode: (o) => ({
    format: "jpg",
    quality: 95,
    dpi: 200,
    targetKb: o.preset === "custom" ? o.kb : (own(PRESETS, o.preset)?.[3] ?? 50),
  }),
});
