import { ToolError, type ToolDef } from "../../core/types";
import { attrsOf, isEl, parseXml, type El } from "../_lib/markup";
import { CHECKER, svgSrc } from "../_lib/svg";

type Opt = { bg: "checker" | "white" | "black" };

/** Parses an SVG and returns its root element and attributes; throws if it isn't one. */
export function svgRoot(src: string): {
  root: El;
  attrs: Map<string, string>;
  nodes: ReturnType<typeof parseXml>["nodes"];
} {
  const { nodes } = parseXml(src);
  const root = nodes.find(isEl);
  if (!root || root.open.name.replace(/^.*:/, "") !== "svg")
    throw new ToolError("This is XML, but its root isn't <svg>.");
  return { root, attrs: new Map(attrsOf(root.open)), nodes };
}

export function size(attrs: Map<string, string>) {
  const vb = (attrs.get("viewBox") ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const num = (v?: string) => (v && /^[\d.]+(px)?$/.test(v.trim()) ? parseFloat(v) : undefined);
  const w = num(attrs.get("width")) ?? (vb.length === 4 ? vb[2] : undefined);
  const h = num(attrs.get("height")) ?? (vb.length === 4 ? vb[3] : undefined);
  return { w, h, viewBox: vb.length === 4 && vb.every(Number.isFinite) ? vb : undefined };
}

const def: ToolDef<string, string, Opt> = {
  id: "svg-viewer",
  name: "SVG Viewer",
  category: "Design",
  template: "text",
  keywords: ["svg viewer", "view svg", "open svg", "svg preview", "render svg", "svg file"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Shows an SVG drawn as an image, on a checkerboard, white or black, with its size, viewBox and element count. It's drawn as an image, so any script inside never runs.",
  options: {
    defaults: { bg: "checker" },
    fields: [
      {
        key: "bg",
        label: "Background",
        type: "segmented",
        choices: [
          ["checker", "Checker"],
          ["white", "White"],
          ["black", "Black"],
        ],
      },
    ],
  },
  async run(src) {
    if (!src.trim()) return "";
    const { root, attrs } = svgRoot(src);
    const { w, h, viewBox } = size(attrs);
    let n = 0;
    const walk = (e: El) => {
      n++;
      e.kids.forEach((k) => isEl(k) && walk(k));
    };
    walk(root);
    return [
      `Size: ${w && h ? `${+w.toFixed(2)} × ${+h.toFixed(2)}` : "not set (scales to fit)"}`,
      `viewBox: ${viewBox ? viewBox.join(" ") : "none"}`,
      `Elements: ${n}`,
      `File size: ${new TextEncoder().encode(src).length.toLocaleString("en")} bytes`,
    ].join("\n");
  },
  preview: (_, o, src) => [
    {
      src: svgSrc(src),
      label: "Drawn as an image",
      style: {
        minHeight: "200px",
        maxHeight: "60vh",
        padding: "16px",
        ...(o.bg === "black" ? { backgroundColor: "#000" } : o.bg === "white" ? { backgroundColor: "#fff" } : CHECKER),
      },
    },
  ],
  examples: [
    {
      name: "a circle",
      input:
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#e11d48"/></svg>',
      expect: "Size: 64 × 64\nviewBox: 0 0 64 64\nElements: 2\nFile size: 136 bytes",
    },
    {
      name: "edge: size from viewBox",
      input: '<svg viewBox="0 0 24 12"><path d="M0 0h24"/></svg>',
      expect: (s) => s.startsWith("Size: 24 × 12\n"),
    },
    { name: "invalid: not svg", input: "<html></html>", error: "root isn't <svg>" },
    { name: "invalid: broken XML", input: "<svg><g></svg>", error: "doesn't match" },
  ],
};
export default def;
