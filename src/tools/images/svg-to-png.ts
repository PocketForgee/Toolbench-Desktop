import { ToolError } from "../../core/types";
import { readAll } from "../../core/bytes";
import { byteFile } from "../../core/files";
import { convertTool, outName, rasterize } from "../_lib/convert";
import { svgSrc } from "../_lib/svg";

type Opt = { width: number; bg: string; clear: boolean };

/** The size an SVG asks for: width/height, else its viewBox, else 300 × 150 as browsers do. */
export function svgSize(svg: string): [number, number] {
  const root = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? "";
  const num = (a: string) => {
    const m = new RegExp(`\\b${a}\\s*=\\s*["']\\s*([\\d.]+)(px)?\\s*["']`, "i").exec(root);
    return m ? Number(m[1]) : NaN;
  };
  const vb = /\bviewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(root);
  let [w, h] = [num("width"), num("height")];
  const [vw, vh] = vb ? [Number(vb[1]), Number(vb[2])] : [NaN, NaN];
  if (!(w > 0) && !(h > 0) && vw > 0 && vh > 0) [w, h] = [vw, vh];
  else if (!(w > 0) && h > 0 && vw > 0) w = (h * vw) / vh;
  else if (!(h > 0) && w > 0 && vh > 0) h = (w * vh) / vw;
  return [w > 0 ? w : 300, h > 0 ? h : 150];
}

export default convertTool<Opt>({
  id: "svg-to-png",
  name: "SVG to PNG",
  keywords: ["svg to png", "convert svg to image", "rasterize svg", "svg icon to png"],
  about:
    "Turn SVG drawings, icons and logos into PNG pictures at the width you pick, sharp at any size, with a transparent or coloured background. Fonts the SVG names are used if this device has them.",
  io: { in: "file[]", out: "image[]" },
  file: {
    accept: ["image/svg+xml"],
    exts: ["svg"],
    reject: "Not an SVG. Pick a .svg file.",
    noun: ["drawing", "drawings"],
    hint: "SVG files. Pick as many as you like.",
  },
  options: {
    defaults: { width: 1024, bg: "#ffffff", clear: true },
    fields: [
      {
        key: "width",
        label: "Width",
        type: "chips",
        choices: [
          [0, "As drawn"],
          [256, "256"],
          [512, "512"],
          [1024, "1024"],
          [2048, "2048"],
          [4096, "4096"],
        ],
      },
      { key: "clear", label: "Transparent background", type: "toggle" },
      { key: "bg", label: "Background", type: "color", when: (o) => !o.clear },
    ],
  },
  async one(f, o) {
    const svg = new TextDecoder().decode(await readAll(byteFile(f), 20 << 20, "SVG"));
    if (!/<svg\b/i.test(svg)) throw new ToolError("This isn't an SVG file.");
    const [w0, h0] = svgSize(svg);
    const w = Number(o.width) || w0;
    // Drawn through <img>, so any script in the SVG never runs.
    const data = await rasterize(svgSrc(svg), () => [w, (w * h0) / w0], { format: "png", bg: o.clear ? "" : o.bg });
    return { data, name: outName(f, "png"), mime: "image/png" };
  },
  examples: [
    "an icon at 1024 wide (rendered by the webview)",
    "edge: an SVG with only a viewBox takes its shape",
    "invalid: a file that isn't SVG is skipped with a clear message",
  ],
});
