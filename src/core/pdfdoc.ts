// The document the engine lays out as a PDF (crates/engine/src/doc.rs, job "doc-pdf"). Sizes are points unless named mm.
export type PdfBlock =
  | {
      type: "text";
      text: string;
      size?: number;
      bold?: boolean;
      color?: string;
      align?: "left" | "center" | "right";
      gap?: number;
    }
  | {
      type: "table";
      cols: { w?: number; align?: "left" | "center" | "right" }[];
      head?: string[];
      rows: string[][];
      size?: number;
      fill?: string;
      lines?: string;
      boldRows?: number[];
    }
  | {
      type: "row";
      cols: number[];
      cells: PdfBlock[][];
      heightMm?: number;
      border?: string;
      fill?: string;
      padMm?: number;
      gapMm?: number;
    }
  | { type: "image"; data: string; widthMm?: number; heightMm?: number; align?: "left" | "center" | "right" }
  | { type: "rule"; color?: string; width?: number }
  | { type: "space"; mm: number }
  | { type: "break" };

export type PdfDoc = {
  /** File name without .pdf. */
  name: string;
  /** "a4", "letter", "legal", "a5", "a6" or "WxH" in mm. */
  page?: string;
  landscape?: boolean;
  marginMm?: number;
  blocks: PdfBlock[];
  /** `{page}` and `{pages}` are filled in. */
  footer?: string;
  title?: string;
  /** Base64 PNG/JPEG filling every page. */
  background?: string;
  border?: string;
};
