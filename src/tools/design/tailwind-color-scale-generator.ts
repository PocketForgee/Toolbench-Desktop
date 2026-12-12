import { ToolError, type ToolDef } from "../../core/types";
import { colorOpt, fromOklch, hex, oklchText, parseColor, swatch, toOklch, type RGB } from "../_lib/color";

type Opt = { color: string; name: string; format: "v4" | "v3"; keep: boolean };

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
// Lightness and relative chroma per step, read off Tailwind v4's default OKLCH palette.
const L = [0.975, 0.945, 0.895, 0.825, 0.74, 0.65, 0.565, 0.49, 0.425, 0.375, 0.28];
const C = [0.08, 0.18, 0.38, 0.62, 0.86, 1, 0.96, 0.86, 0.72, 0.58, 0.44];

export function scale(base: RGB, keep: boolean): RGB[] {
  const o = toOklch(base);
  const out = STEPS.map((_, i) => fromOklch(L[i]!, o.c * C[i]!, o.h));
  if (keep) {
    // Put the exact color at the step whose lightness is closest.
    const at = L.reduce((best, l, i) => (Math.abs(l - o.l) < Math.abs(L[best]! - o.l) ? i : best), 0);
    out[at] = { ...base, a: 1 };
  }
  return out;
}

const def: ToolDef<null, string, Opt> = {
  id: "tailwind-color-scale-generator",
  name: "Tailwind Color Scale Generator",
  category: "Design",
  template: "generator",
  keywords: ["tailwind colors", "color scale", "50 to 950", "tailwind theme", "brand palette", "design tokens"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A full 50–950 Tailwind scale from one brand color, spaced like Tailwind's own palette in OKLCH. Paste it into @theme (v4) or tailwind.config (v3).",
  options: {
    defaults: { color: "#0d9488", name: "brand", format: "v4", keep: true },
    fields: [
      { key: "color", label: "Brand color", type: "color" },
      { key: "name", label: "Name", type: "text", placeholder: "brand" },
      {
        key: "format",
        label: "For",
        type: "segmented",
        choices: [
          ["v4", "Tailwind v4 (@theme)"],
          ["v3", "Tailwind v3 (config)"],
        ],
      },
      { key: "keep", label: "Keep my exact color in the scale", type: "toggle" },
    ],
  },
  async run(_, o) {
    const c = colorOpt(o.color, "brand color");
    const name = (typeof o.name === "string" ? o.name.trim() : "") || "brand";
    if (!/^[a-z][a-z0-9-]*$/i.test(name))
      throw new ToolError("Use letters, digits and - for the name, like brand or ocean-blue.");
    const s = scale(c, o.keep !== false);
    if (o.format === "v3")
      return [
        `${/-/.test(name) ? JSON.stringify(name) : name}: {`,
        ...s.map((x, i) => `  ${STEPS[i]}: "${hex(x)}",`),
        "},",
      ].join("\n");
    return ["@theme {", ...s.map((x, i) => `  --color-${name}-${STEPS[i]}: ${oklchText(x)};`), "}"].join("\n");
  },
  preview(out) {
    const vals = out.split("\n").slice(1, -1);
    return vals.map((l, i) => swatch(parseColor(l.replace(/^.*?: "?|"?,?;?$/g, "")), String(STEPS[i])));
  },
  examples: [
    {
      name: "a teal brand for v4",
      input: null,
      expect: (s) =>
        s.startsWith("@theme {\n  --color-brand-50: oklch(97.5% ") &&
        s.split("\n").length === 13 &&
        s.includes("--color-brand-950: oklch(28% "),
    },
    {
      name: "edge: v3 keeps the exact hex at its step",
      input: null,
      opts: { format: "v3" },
      expect: (s) => s.startsWith('brand: {\n  50: "#') && s.includes('"#0d9488"') && s.endsWith("},"),
    },
    {
      name: "edge: lighter steps are lighter",
      input: null,
      opts: { color: "#7c3aed", keep: false, format: "v3" },
      expect: (s) => {
        const ls = [...s.matchAll(/"(#\w+)"/g)].map((m) => toOklch(parseColor(m[1]!)).l);
        return ls.length === 11 && ls.every((l, i) => i === 0 || l < ls[i - 1]!);
      },
    },
    { name: "invalid: name with spaces", input: null, opts: { name: "my brand" }, error: "for the name" },
  ],
};
export default def;
