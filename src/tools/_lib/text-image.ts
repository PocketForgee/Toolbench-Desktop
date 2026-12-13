// Text drawn by the web view as a transparent PNG: our FFmpeg has no drawtext (it needs HarfBuzz),
// and the web view already shapes every script (Devanagari, Arabic, emoji) correctly.
import { ToolError } from "../../core/types";

export interface TextStyle {
  /** Font size in px at the video's own resolution. */
  size: number;
  color: string;
  /** "box" puts a dark rounded panel behind; "shadow" a soft shadow; "none" plain. */
  back: "box" | "shadow" | "none";
  bold: boolean;
  /** Longest line in px before wrapping. */
  width: number;
  align: "left" | "center" | "right";
  /** Draw on a fixed w×h canvas (text at its bottom), so a series of PNGs share one size. */
  fixed?: { w: number; h: number };
}

function wrap(ctx: OffscreenCanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > max && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/** PNG bytes of `text`, sized to fit it. */
export async function textPng(text: string, s: TextStyle): Promise<{ png: Uint8Array; w: number; h: number }> {
  if (!text.trim() && !s.fixed) throw new ToolError("Type the text first.");
  if (typeof OffscreenCanvas === "undefined") throw new ToolError("Drawing text needs the app.");
  const font = `${s.bold ? "700" : "500"} ${s.size}px system-ui, "Noto Sans", "Noto Sans Devanagari", sans-serif`;
  const probe = new OffscreenCanvas(8, 8).getContext("2d")!;
  probe.font = font;
  const lines = wrap(probe, text, s.width);
  const lh = Math.round(s.size * 1.25);
  const pad = s.back === "box" ? Math.round(s.size * 0.5) : Math.round(s.size * 0.2);
  const tw = Math.ceil(Math.max(...lines.map((l) => probe.measureText(l).width)));
  const bw = (tw + pad * 2 + 1) & ~1;
  const bh = (lh * lines.length + pad * 2 + 1) & ~1;
  const w = s.fixed?.w ?? bw;
  const h = s.fixed?.h ?? bh;
  // The text block's top-left on the canvas: centred, at the bottom when the canvas is fixed.
  const ox = Math.round((w - bw) / 2);
  const oy = h - bh;
  const c = new OffscreenCanvas(w, h);
  const g = c.getContext("2d")!;
  if (!text.trim())
    return { png: new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer()), w, h };
  if (s.back === "box") {
    g.fillStyle = "rgba(0,0,0,0.6)";
    g.beginPath();
    g.roundRect(ox, oy, bw, bh, Math.round(s.size * 0.3));
    g.fill();
  }
  g.font = font;
  g.textBaseline = "middle";
  g.textAlign = s.align;
  g.fillStyle = s.color;
  if (s.back === "shadow") {
    g.shadowColor = "rgba(0,0,0,0.8)";
    g.shadowBlur = Math.round(s.size * 0.15);
    g.shadowOffsetY = Math.round(s.size * 0.05);
  }
  const x = ox + (s.align === "left" ? pad : s.align === "right" ? bw - pad : bw / 2);
  lines.forEach((l, i) => g.fillText(l, x, oy + pad + lh * i + lh / 2));
  const blob = await c.convertToBlob({ type: "image/png" });
  return { png: new Uint8Array(await blob.arrayBuffer()), w, h };
}
