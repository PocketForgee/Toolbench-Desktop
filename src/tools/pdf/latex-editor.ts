import type { ToolDef } from "../../core/types";

// A studio: src/studios/latex/LatexEditor.tsx. A LaTeX subset (tex.ts) laid out by the engine's PDF writer.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "latex-editor",
  name: "LaTeX Editor",
  category: "PDF",
  template: "studio",
  studio: () => import("../../studios/latex/LatexEditor"),
  keywords: ["latex editor offline", "write latex on phone", "latex to pdf", "tex document", "math homework pdf"],
  io: { in: "none", out: "pdf" },
  platforms: ["windows", "android"],
  about:
    "Write documents in LaTeX and get a PDF on this device: title, sections, bold and italics, lists, tables, quotes, code, footnotes and maths (Greek letters, powers, fractions, roots, numbered equations). The preview follows as you type. Packages, macros and pictures aren't supported; anything left out is listed.",
  run: async () => null,
  examples: [
    { name: "The sample lab report: title, 4 sections, a ruled table and equation (1) in the PDF", input: null },
    { name: "$x^2 + \\alpha$ shows as x² + α", input: null },
    { name: "edge: \\usepackage{tikz} and \\includegraphics are listed as left out", input: null },
  ],
};
export default def;
