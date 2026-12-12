import { own } from "../_lib/graphic";
import { imageTool, FORMAT_FIELD, type OutFormat } from "../_lib/imagetool";

type Opt = { look: string; cube: string; amount: number; format: OutFormat };
type RGB = [number, number, number];

const lum = ([r, g, b]: RGB) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as RGB;
const s = (x: number) => x * x * (3 - 2 * x);

/** Built-in grades, each a function on 0–1 RGB. */
export const LOOKS: Record<string, [label: string, f: (c: RGB) => RGB]> = {
  tealOrange: [
    "Teal and orange",
    (c) => mix(c, lum(c) < 0.5 ? [0.05, 0.35, 0.42] : [1, 0.62, 0.3], 0.28 * Math.abs(lum(c) - 0.5) * 2),
  ],
  warmFilm: ["Warm film", (c) => c.map((v, i) => 0.04 + 0.92 * s(v) + [0.04, 0.01, -0.04][i]!) as RGB],
  coolMorning: ["Cool morning", (c) => mix(c, [c[0] * 0.9, c[1] * 0.98, Math.min(1, c[2] * 1.1 + 0.03)], 1)],
  bleach: ["Bleach bypass", (c) => mix(c, [lum(c), lum(c), lum(c)].map(s) as RGB, 0.55)],
  matte: ["Faded matte", (c) => c.map((v) => 0.08 + v * 0.84) as RGB],
  mono: ["Contrasty black and white", (c) => [s(lum(c)), s(lum(c)), s(lum(c))]],
  golden: ["Golden hour", (c) => mix(c, [Math.min(1, c[0] * 1.08 + 0.04), c[1] * 1.0 + 0.02, c[2] * 0.82], 1)],
};

/** A 17-point .cube file for a look (the same format colour graders export). */
export function cubeText(f: (c: RGB) => RGB, n = 17): string {
  const lines = [`LUT_3D_SIZE ${n}`];
  for (let b = 0; b < n; b++)
    for (let g = 0; g < n; g++)
      for (let r = 0; r < n; r++) {
        const out = f([r / (n - 1), g / (n - 1), b / (n - 1)]);
        lines.push(out.map((v) => Math.min(1, Math.max(0, v)).toFixed(4)).join(" "));
      }
  return lines.join("\n");
}

export default imageTool<Opt>({
  id: "lut-color-grade-cube",
  name: "LUT Color Grade (.cube)",
  keywords: ["apply lut to photo", "cube lut", "color grading", "film look lut"],
  about:
    "Colour-grade photos with a 3D LUT: pick a built-in look, or paste the text of any .cube file from your editing app or a LUT pack. Strength blends the grade with the original.",
  suffix: "-graded",
  options: {
    defaults: { look: "tealOrange", cube: "", amount: 100, format: "same" },
    fields: [
      {
        key: "look",
        label: "Look",
        type: "select",
        choices: [
          ...Object.entries(LOOKS).map(([k, [label]]) => [k, label] as [string, string]),
          ["custom", "My .cube file (paste below)"],
        ],
      },
      {
        key: "cube",
        label: ".cube file text",
        type: "text",
        multiline: true,
        placeholder: "LUT_3D_SIZE 33\n0.0000 0.0000 0.0000\n…",
        hint: "Open the .cube in any text app, copy all, paste here",
        when: (o) => o.look === "custom",
      },
      { key: "amount", label: "Strength", type: "slider", min: 0, max: 100 },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [
    {
      op: "lut",
      cube: o.look === "custom" ? o.cube : cubeText((own(LOOKS, o.look) ?? LOOKS.tealOrange!)[1]),
      amount: o.amount / 100,
    },
  ],
});
