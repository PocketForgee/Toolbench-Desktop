// Color parsing, conversion and contrast for the design tools. OKLab/OKLCH per Björn Ottosson.
import { ToolError, type PreviewBox } from "../../core/types";

/** sRGB channels 0–255 (unrounded), alpha 0–1. */
export type RGB = { r: number; g: number; b: number; a: number };

const NAMED_RAW =
  "aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000 blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000 greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32";
/** CSS named colors, name → hex. */
export const NAMED = new Map<string, string>();
{
  const w = NAMED_RAW.split(" ");
  for (let i = 0; i < w.length; i += 2) NAMED.set(w[i]!, w[i + 1]!);
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const fromHex = (h: string): RGB => {
  const full = h.length <= 4 ? [...h].map((c) => c + c).join("") : h;
  const n = (i: number) => parseInt(full.slice(i, i + 2), 16);
  return { r: n(0), g: n(2), b: n(4), a: full.length === 8 ? n(6) / 255 : 1 };
};

function hue(t: string): number {
  const m = /^(-?[\d.]+(?:e[+-]?\d+)?)(deg|grad|rad|turn)?$/.exec(t);
  if (!m || !Number.isFinite(Number(m[1]))) throw new Error();
  const v = Number(m[1]);
  const deg = m[2] === "turn" ? v * 360 : m[2] === "rad" ? (v * 180) / Math.PI : m[2] === "grad" ? v * 0.9 : v;
  return ((deg % 360) + 360) % 360;
}
/** A number, or a percentage of `ref`; "none" is 0. */
function num(t: string, ref: number): number {
  if (t === "none") return 0;
  const m = /^(-?[\d.]+(?:e[+-]?\d+)?)(%)?$/.exec(t);
  if (!m || !Number.isFinite(Number(m[1]))) throw new Error();
  return m[2] ? (Number(m[1]) / 100) * ref : Number(m[1]);
}

/** Any CSS color: names, #hex (3, 4, 6, 8 digits), rgb(), hsl(), hwb(), oklch(), oklab(), old and new syntax. */
export function parseColor(input: string): RGB {
  const s = input.trim().toLowerCase();
  const fail = () =>
    new ToolError(
      `“${input.trim().slice(0, 40)}” isn't a color. Try #3b82f6, rgb(59 130 246), hsl(217 91% 60%) or a name like teal.`,
    );
  if (s === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  const named = NAMED.get(s);
  if (named) return fromHex(named);
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$|^([0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
  if (hex) return fromHex(hex[1] ?? hex[2]!);
  const fn = /^(rgba?|hsla?|hwb|oklch|oklab)\(\s*(.*?)\s*\)$/.exec(s);
  if (!fn) throw fail();
  const tokens = fn[2]!.replace(/,/g, " ").replace(/\//g, " / ").split(/\s+/).filter(Boolean);
  const slash = tokens.indexOf("/");
  const ch = slash >= 0 ? tokens.slice(0, slash) : tokens.slice(0, 3);
  const alphaTok = slash >= 0 ? tokens[slash + 1] : tokens[3];
  if (ch.length !== 3 || (slash >= 0 && tokens.length !== 5) || (slash < 0 && tokens.length > 4)) throw fail();
  try {
    const a = alphaTok === undefined ? 1 : clamp01(num(alphaTok, 1));
    const [x, y, z] = ch as [string, string, string];
    let c: RGB;
    switch (fn[1]) {
      case "rgb":
      case "rgba":
        c = { r: num(x, 255), g: num(y, 255), b: num(z, 255), a };
        break;
      case "hsl":
      case "hsla":
        c = fromHsl(hue(x), num(y.replace(/%$/, ""), 100), num(z.replace(/%$/, ""), 100), a);
        break;
      case "hwb": {
        let w = num(y.replace(/%$/, ""), 100) / 100;
        let bl = num(z.replace(/%$/, ""), 100) / 100;
        if (w + bl > 1) [w, bl] = [w / (w + bl), bl / (w + bl)];
        const p = fromHsl(hue(x), 100, 50, a);
        const k = (v: number) => (v / 255) * (1 - w - bl) * 255 + w * 255;
        c = { r: k(p.r), g: k(p.g), b: k(p.b), a };
        break;
      }
      case "oklch":
        c = fromOklch(num(x, 1), num(y, 0.4), hue(z), a);
        break;
      default:
        c = fromOklab(num(x, 1), num(y, 0.4), num(z, 0.4), a);
    }
    return clampRgb(c);
  } catch (e) {
    if (e instanceof ToolError) throw e;
    throw fail();
  }
}

/** A color option: empty and unreadable values become a ToolError naming the field. */
export function colorOpt(v: unknown, what = "color"): RGB {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) throw new ToolError(`Enter the ${what}.`);
  return parseColor(s);
}

export const clampRgb = (c: RGB): RGB => ({
  r: Math.min(255, Math.max(0, c.r)),
  g: Math.min(255, Math.max(0, c.g)),
  b: Math.min(255, Math.max(0, c.b)),
  a: clamp01(c.a),
});

const h2 = (n: number) =>
  Math.round(Math.min(255, Math.max(0, n)))
    .toString(16)
    .padStart(2, "0");
/** #rrggbb, or #rrggbbaa when not opaque. */
export const hex = (c: RGB) => `#${h2(c.r)}${h2(c.g)}${h2(c.b)}${c.a < 1 ? h2(c.a * 255) : ""}`;
const alpha = (c: RGB) => (c.a < 1 ? ` / ${+c.a.toFixed(3)}` : "");
export const rgbText = (c: RGB) => `rgb(${Math.round(c.r)} ${Math.round(c.g)} ${Math.round(c.b)}${alpha(c)})`;
export const hslText = (c: RGB) => {
  const { h, s, l } = toHsl(c);
  return `hsl(${Math.round(h)} ${Math.round(s)}% ${Math.round(l)}%${alpha(c)})`;
};
export const oklchText = (c: RGB) => {
  const { l, c: ch, h } = toOklch(c);
  return `oklch(${+(l * 100).toFixed(2)}% ${+ch.toFixed(4)} ${ch < 0.00005 ? 0 : +h.toFixed(2)}${alpha(c)})`;
};

export function toHsl(c: RGB): { h: number; s: number; l: number } {
  const r = c.r / 255,
    g = c.g / 255,
    b = c.b / 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: s * 100, l: l * 100 };
}

export function fromHsl(h: number, s: number, l: number, a = 1): RGB {
  const S = clamp01(s / 100),
    L = clamp01(l / 100);
  const k = (n: number) => (n + h / 30) % 12;
  const f = (n: number) => 255 * (L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)));
  return { r: f(0), g: f(8), b: f(4), a };
}

const lin = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const gam = (c: number) =>
  255 * (Math.abs(c) <= 0.0031308 ? 12.92 * c : Math.sign(c) * (1.055 * Math.abs(c) ** (1 / 2.4) - 0.055));

export function toOklab(c: RGB): { L: number; a: number; b: number } {
  const r = lin(c.r),
    g = lin(c.g),
    b = lin(c.b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** Unclamped: channels may fall outside 0–255 for colors sRGB can't show. */
export function fromOklab(L: number, a: number, b: number, alpha = 1): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return {
    r: gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    a: alpha,
  };
}

export function toOklch(c: RGB): { l: number; c: number; h: number } {
  const { L, a, b } = toOklab(c);
  return { l: L, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

// Half a step of overshoot is rounding, not a color outside sRGB: clamp it rather than cut chroma.
const inGamut = (c: RGB) => [c.r, c.g, c.b].every((v) => v >= -0.5 && v <= 255.5);
/** OKLCH to sRGB, lowering chroma (keeping lightness and hue) until it fits. */
export function fromOklch(l: number, c: number, h: number, alpha = 1): RGB {
  const L = clamp01(l);
  const at = (ch: number) =>
    fromOklab(L, ch * Math.cos((h * Math.PI) / 180), ch * Math.sin((h * Math.PI) / 180), alpha);
  let out = at(Math.max(0, c));
  if (inGamut(out)) return clampRgb(out);
  let lo = 0,
    hi = Math.max(0, c);
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(at(mid))) lo = mid;
    else hi = mid;
  }
  out = at(lo);
  return clampRgb(out);
}

/** WCAG 2 relative luminance. */
export const luminance = (c: RGB) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
/** WCAG 2 contrast ratio, 1–21. */
export const contrast = (x: RGB, y: RGB) => {
  const [a, b] = [luminance(x), luminance(y)].sort((p, q) => q - p) as [number, number];
  return (a + 0.05) / (b + 0.05);
};
/** `top` painted over an opaque `under`. */
export const over = (top: RGB, under: RGB): RGB => ({
  r: top.r * top.a + under.r * (1 - top.a),
  g: top.g * top.a + under.g * (1 - top.a),
  b: top.b * top.a + under.b * (1 - top.a),
  a: 1,
});

/** t of the way from a to b, in OKLab (even-looking steps) or plain sRGB. */
export function mix(a: RGB, b: RGB, t: number, space: "oklab" | "srgb" = "oklab"): RGB {
  const k = (x: number, y: number) => x + (y - x) * t;
  if (space === "srgb") return { r: k(a.r, b.r), g: k(a.g, b.g), b: k(a.b, b.b), a: k(a.a, b.a) };
  const p = toOklab(a),
    q = toOklab(b);
  return clampRgb(fromOklab(k(p.L, q.L), k(p.a, q.a), k(p.b, q.b), k(a.a, b.a)));
}

/** The closest CSS color name, by OKLab distance. */
export function nearestName(c: RGB): string {
  const p = toOklab(c);
  let best = "",
    dist = Infinity;
  for (const [name, h] of NAMED) {
    const q = toOklab(fromHex(h));
    const d = (p.L - q.L) ** 2 + (p.a - q.a) ** 2 + (p.b - q.b) ** 2;
    if (d < dist) [best, dist] = [name, d];
  }
  return best;
}

/** A color turned by `deg` around the OKLCH hue circle. */
export const rotate = (c: RGB, deg: number): RGB => {
  const o = toOklch(c);
  return fromOklch(o.l, o.c, (o.h + deg + 360) % 360, c.a);
};

/** Black or white, whichever reads better on c. */
export const inkOn = (c: RGB): RGB =>
  contrast(c, { r: 0, g: 0, b: 0, a: 1 }) >= contrast(c, { r: 255, g: 255, b: 255, a: 1 })
    ? { r: 0, g: 0, b: 0, a: 1 }
    : { r: 255, g: 255, b: 255, a: 1 };
/** A preview swatch of c, captioned with its hex unless told otherwise. */
export const swatch = (c: RGB, label = hex(c)): PreviewBox => ({ style: { background: hex(c) }, label });
/** Two decimals, never rounded up: 4.499 must not read as a pass at 4.5. */
export const ratio = (x: number) => `${(Math.floor(x * 100) / 100).toFixed(2)}:1`;
