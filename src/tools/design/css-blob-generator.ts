import type { ToolDef } from "../../core/types";
import { colorOpt, hex } from "../_lib/color";
import { int, randomIndex } from "../_lib/random";

type Opt = { color: string; size: number; wobble: number; animate: boolean };

/** Eight border-radius percentages around 50%, each pair adding to 100 so the edges meet. */
function shape(wobble: number): string {
  const p = () => 50 - wobble + randomIndex(wobble * 2 + 1);
  const [a, b, c, d] = [p(), p(), p(), p()];
  return `${a}% ${100 - a}% ${b}% ${100 - b}% / ${c}% ${d}% ${100 - d}% ${100 - c}%`;
}

const def: ToolDef<null, string, Opt> = {
  id: "css-blob-generator",
  name: "CSS Blob Generator",
  category: "Design",
  template: "generator",
  keywords: ["css blob", "organic shape", "border-radius blob", "morphing blob", "blob shape", "random shape"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A random organic blob made only from border-radius, with an optional slow morph between two shapes. Press Again for a new one.",
  options: {
    defaults: { color: "#7c5cff", size: 240, wobble: 20, animate: false },
    fields: [
      { key: "color", label: "Color", type: "color" },
      { key: "size", label: "Size", type: "slider", min: 40, max: 600, step: 10 },
      { key: "wobble", label: "Wobble", type: "slider", min: 5, max: 40, ends: ["Round", "Wild"] },
      { key: "animate", label: "Morph slowly", type: "toggle" },
    ],
  },
  async run(_, o) {
    const c = colorOpt(o.color);
    const w = int(o.wobble, 1, 45, 20);
    const first = shape(w);
    const lines = [
      ".blob {",
      `  width: ${int(o.size, 10, 2000, 240)}px;`,
      "  aspect-ratio: 1;",
      `  background: ${hex(c)};`,
      `  border-radius: ${first};`,
    ];
    if (o.animate !== true) return [...lines, "}"].join("\n");
    return [
      ...lines,
      "  animation: blob-morph 8s ease-in-out infinite alternate;",
      "}",
      "@keyframes blob-morph {",
      `  to { border-radius: ${shape(w)}; }`,
      "}",
      "@media (prefers-reduced-motion: reduce) {",
      "  .blob { animation: none; }",
      "}",
    ].join("\n");
  },
  preview(out) {
    const get = (k: string) => new RegExp(`^  ${k}: (.+);$`, "m").exec(out)?.[1] ?? "";
    return [
      {
        style: {
          background: get("background"),
          borderRadius: get("border-radius"),
          width: "160px",
          height: "160px",
          minHeight: "0",
          margin: "0 auto",
        },
      },
    ];
  },
  examples: [
    {
      name: "a purple blob",
      input: null,
      expect: (s) => {
        const m = /border-radius: (\d+)% (\d+)% (\d+)% (\d+)% \/ (\d+)% (\d+)% (\d+)% (\d+)%;/.exec(s);
        return (
          !!m &&
          Number(m[1]) + Number(m[2]) === 100 &&
          Number(m[1]) >= 30 &&
          Number(m[1]) <= 70 &&
          s.includes("background: #7c5cff;")
        );
      },
    },
    {
      name: "edge: morphing adds keyframes and a reduced-motion stop",
      input: null,
      opts: { animate: true },
      expect: (s) => s.includes("@keyframes blob-morph") && s.includes("animation: none;"),
    },
    { name: "invalid: bad color", input: null, opts: { color: "blobby" }, error: "isn't a color" },
  ],
};
export default def;
