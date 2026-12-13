// Shared bits for the diagram studios' SVG: escaping, wrapping text and the light palette (DESIGN.md pastels).

export const INK = "#2b2838";
export const CARD = "#fffdf8";
export const LINE = "#d8d3c7";
export const ACCENT = "#4a6f96";
export const PASTELS = ["#c9bce6", "#bbd2ae", "#b7cfe6", "#f2c2ac", "#edcb8a", "#ebc0c9"];
export const FONT = `font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"`;

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Breaks text into lines of at most `max` characters at spaces (long words are cut). */
export function wrap(text: string, max: number, maxLines = 6) {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (let w of para.split(/\s+/).filter(Boolean)) {
      while (w.length > max) {
        if (line) out.push(line);
        out.push(w.slice(0, max));
        w = w.slice(max);
        line = "";
      }
      if (!line) line = w;
      else if (line.length + 1 + w.length <= max) line += ` ${w}`;
      else {
        out.push(line);
        line = w;
      }
    }
    out.push(line);
  }
  const lines = out.length ? out : [""];
  return lines.length > maxLines ? [...lines.slice(0, maxLines - 1), `${lines[maxLines - 1]}…`] : lines;
}

/** Roughly how wide a line of 14 px system text is. */
export const textW = (s: string, size = 14) => s.length * size * 0.56;

/** A whole SVG file around `inner`, with a white background so PNGs aren't transparent. */
export const svgDoc = (box: { x: number; y: number; w: number; h: number }, inner: string, pad = 20) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.x - pad} ${box.y - pad} ${box.w + 2 * pad} ${box.h + 2 * pad}" width="${Math.ceil(box.w + 2 * pad)}" height="${Math.ceil(box.h + 2 * pad)}"><rect x="${box.x - pad}" y="${box.y - pad}" width="${box.w + 2 * pad}" height="${box.h + 2 * pad}" fill="#ffffff"/>${inner}</svg>`;
