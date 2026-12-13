import { runJob } from "../../core/jobs";
import { byteFile, type PickedFile } from "../../core/files";
import { readAll } from "../../core/bytes";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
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

async function render(svg: string, o: Opt): Promise<string> {
  if (!/<svg\b/i.test(svg)) throw new ToolError("This isn't an SVG file.");
  const [w0, h0] = svgSize(svg);
  const w = Math.max(1, Math.min(8192, Math.round(Number(o.width) || w0)));
  const h = Math.max(1, Math.min(8192, Math.round((w * h0) / w0)));
  // Drawn through <img>, so any script in the SVG never runs.
  const img = new Image();
  img.src = svgSrc(svg);
  await img.decode().catch(() => {
    throw new ToolError("This SVG can't be drawn. It may be damaged.");
  });
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  if (!o.clear) {
    ctx.fillStyle = o.bg;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);
  return c.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
}

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "svg-to-png",
  name: "SVG to PNG",
  category: "Images",
  template: "file",
  keywords: ["svg to png", "convert svg to image", "rasterize svg", "svg icon to png"],
  io: { in: "file[]", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "Turn SVG drawings, icons and logos into PNG pictures at the width you pick, sharp at any size, with a transparent or coloured background. Fonts the SVG names are used if this device has them.",
  file: {
    accept: ["image/svg+xml"],
    exts: ["svg"],
    reject: "Not an SVG. Pick a .svg file.",
    noun: ["drawing", "drawings"],
    verb: ["Drawing", "Done"],
    hint: "SVG files. Pick as many as you like.",
    hand: "done on this phone",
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
  async run(input, o, ctx) {
    const items: object[] = [];
    const errors: [number, string][] = [];
    for (const [index, f] of input.files.entries()) {
      ctx.signal.throwIfAborted();
      try {
        const bytes = await readAll(byteFile(f as PickedFile), 20 << 20, "SVG");
        const data = await render(new TextDecoder().decode(bytes), o);
        items.push({ index, name: `${f.name.replace(/\.svg$/i, "")}.png`, data, mime: "image/png" });
        input.onFile?.({ index, done: index + 1, total: input.files.length, error: null });
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") throw e;
        const msg = e instanceof Error ? e.message : String(e);
        errors.push([index, msg]);
        input.onFile?.({ index, done: index + 1, total: input.files.length, error: msg });
      }
    }
    const r = items.length
      ? await runJob("write-files", { files: [] }, { items }, ctx.signal)
      : { outputs: [], errors: [] };
    return { ...r, errors: [...r.errors, ...errors] };
  },
  examples: [
    { name: "an icon at 1024 wide (rendered by the webview)", input: { files: [] } },
    { name: "edge: an SVG with only a viewBox takes its shape", input: { files: [] } },
    { name: "invalid: a file that isn't SVG is skipped with a clear message", input: { files: [] } },
  ],
};
export default def;
