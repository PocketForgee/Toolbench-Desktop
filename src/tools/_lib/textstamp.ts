// Text drawn by the webview (any script, any emoji, the app's own fonts) into a PNG the engine lays on photos
// (crates/engine/src/stamp.rs). Sizes are in percent of the photo's width, so one drawing fits every photo in a batch.
import { ToolError, type OptionField } from "../../core/types";
import { colorOpt } from "./color";

/** The drawing's width stands for this many pixels of photo width. */
const W0 = 2000;

export const FONT_STACK: Record<string, string> = {
  sans: "Inter, 'Segoe UI', Roboto, sans-serif",
  serif: "Georgia, 'Noto Serif', 'Times New Roman', serif",
  heavy: "Impact, Anton, 'Arial Black', sans-serif-condensed, sans-serif",
  hand: "Caveat, 'Segoe Print', cursive",
  mono: "'Courier New', 'Droid Sans Mono', monospace",
};

export const FONT_FIELD: OptionField = {
  key: "font",
  label: "Font",
  type: "select",
  choices: [
    ["sans", "Clean"],
    ["serif", "Classic serif"],
    ["heavy", "Heavy (memes)"],
    ["hand", "Handwritten"],
    ["mono", "Typewriter"],
  ],
};

export const ANCHOR_FIELD: OptionField = {
  key: "anchor",
  label: "Where",
  type: "select",
  choices: [
    ["tl", "Top left"],
    ["t", "Top"],
    ["tr", "Top right"],
    ["l", "Left"],
    ["center", "Middle"],
    ["r", "Right"],
    ["bl", "Bottom left"],
    ["b", "Bottom"],
    ["br", "Bottom right"],
  ],
};

export interface TextSpec {
  text: string;
  font?: string;
  weight?: number;
  /** Letter height, in percent of the photo's width. */
  size: number;
  color: string;
  /** Outline colour, or empty. */
  outline?: string;
  /** A rounded box behind the text, or empty. */
  box?: string;
  /** Fill the whole width with this colour (a caption bar), text centred in it. */
  band?: string;
  align?: CanvasTextAlign;
  upper?: boolean;
  /** Wrap at this share of the photo's width. */
  wrap?: number;
  angle?: number;
}

export interface Drawn {
  /** PNG, base64. */
  png: string;
  /** Its width and height as shares of the photo's width. */
  width: number;
  height: number;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let cur = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = cur ? `${cur} ${word}` : word;
      if (!cur || ctx.measureText(next).width <= max) cur = next;
      else {
        out.push(cur);
        cur = word;
      }
    }
    out.push(cur);
  }
  return out;
}

const css = (v: string, what: string) => {
  const c = colorOpt(v, what);
  return `rgba(${c.r},${c.g},${c.b},${c.a})`;
};

/** Draws the text and returns it as a PNG sized for the engine's Stamp step. */
export async function drawText(s: TextSpec): Promise<Drawn> {
  const text = String(s.text ?? "").trim();
  if (!text) throw new ToolError("Type some text.");
  const size = Math.max(0.5, Math.min(40, Number(s.size) || 5));
  const px = (size / 100) * W0;
  const font = `${s.weight ?? (s.font === "heavy" ? 900 : 700)} ${px.toFixed(1)}px ${FONT_STACK[s.font ?? "sans"] ?? FONT_STACK.sans}`;
  try {
    await document.fonts.load(font, text);
  } catch {
    // A missing font falls back to the next in the stack.
  }
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) throw new ToolError("This device can't draw text on pictures.");
  probe.font = font;
  const body = s.upper ? text.toLocaleUpperCase() : text;
  const lines = wrapLines(probe, body, (s.wrap ?? 0.9) * W0);
  const lh = px * 1.18;
  const textW = Math.max(...lines.map((l) => probe.measureText(l).width), 1);
  const pad = s.band ? px * 0.6 : s.box ? px * 0.4 : s.outline ? px * 0.14 : px * 0.06;
  const w = s.band ? W0 : textW + 2 * pad;
  const h = lines.length * lh + 2 * pad - (lh - px) * 0.5;
  const rad = ((Number(s.angle) || 0) * Math.PI) / 180;
  const cw = Math.ceil(Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad)));
  const ch = Math.ceil(Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad)));
  if (cw > 8192 || ch > 8192) throw new ToolError("That text is too large. Make it smaller or shorter.");
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(cw / 2, ch / 2);
  ctx.rotate(rad);
  ctx.translate(-w / 2, -h / 2);
  if (s.band) {
    ctx.fillStyle = css(s.band, "Band colour");
    ctx.fillRect(0, 0, w, h);
  } else if (s.box) {
    ctx.fillStyle = css(s.box, "Box colour");
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, px * 0.3);
    ctx.fill();
  }
  ctx.font = font;
  ctx.textBaseline = "alphabetic";
  const align = s.align ?? "center";
  ctx.textAlign = align;
  const x = align === "left" ? pad : align === "right" ? w - pad : w / 2;
  ctx.fillStyle = css(s.color, "Text colour");
  if (s.outline) {
    ctx.strokeStyle = css(s.outline, "Outline colour");
    ctx.lineWidth = px * 0.14;
    ctx.lineJoin = "round";
  }
  lines.forEach((l, i) => {
    const y = pad + px * 0.9 + i * lh;
    if (s.outline) ctx.strokeText(l, x, y);
    ctx.fillText(l, x, y);
  });
  const png = canvas.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
  return { png, width: cw / W0, height: ch / W0 };
}
