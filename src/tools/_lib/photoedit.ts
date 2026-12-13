// Photo Editor's edit stack: the engine steps for an edit, and the same colour maths for the screen preview
// (crates/engine/src/ops.rs Adjust, Gray, Sepia), so the preview matches the saved file.
import { ratioOp, type Op } from "./imagetool";

export type Edit = {
  rotate: number;
  flip: boolean;
  shape: string;
  brightness: number;
  contrast: number;
  saturation: number;
  look: "none" | "gray" | "sepia";
};
export const START: Edit = {
  rotate: 0,
  flip: false,
  shape: "",
  brightness: 0,
  contrast: 0,
  saturation: 0,
  look: "none",
};

/** The engine steps for an edit, in the order the preview draws them. */
export function editOps(e: Edit): Op[] {
  const out: Op[] = [];
  if (e.rotate) out.push({ op: "rotate", deg: e.rotate });
  if (e.flip) out.push({ op: "flip", h: true, v: false });
  if (e.shape) out.push(ratioOp(e.shape));
  if (e.brightness || e.contrast || e.saturation)
    out.push({
      op: "adjust",
      brightness: e.brightness / 100,
      contrast: e.contrast / 100,
      saturation: e.saturation / 100,
    });
  if (e.look === "gray") out.push({ op: "gray" });
  if (e.look === "sepia") out.push({ op: "sepia", amount: 1 });
  return out;
}

/** The colour steps on raw pixels, as the engine does them. */
export function colour(d: Uint8ClampedArray, e: Edit) {
  const b = (e.brightness / 100) * 255;
  const f = Math.min(20, Math.tan(((e.contrast / 100 + 1) * Math.PI) / 4));
  const s = 1 + e.saturation / 100;
  const lut = new Uint8ClampedArray(256).map((_, v) => Math.round((v + b - 128) * f + 128));
  for (let i = 0; i < d.length; i += 4) {
    let [r, g, bl] = [lut[d[i]!]!, lut[d[i + 1]!]!, lut[d[i + 2]!]!];
    if (s !== 1) {
      const l = 0.299 * r + 0.587 * g + 0.114 * bl;
      [r, g, bl] = [l + (r - l) * s, l + (g - l) * s, l + (bl - l) * s];
    }
    if (e.look === "gray") r = g = bl = 0.299 * r + 0.587 * g + 0.114 * bl;
    else if (e.look === "sepia")
      [r, g, bl] = [
        0.393 * r + 0.769 * g + 0.189 * bl,
        0.349 * r + 0.686 * g + 0.168 * bl,
        0.272 * r + 0.534 * g + 0.131 * bl,
      ];
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = bl;
  }
}
