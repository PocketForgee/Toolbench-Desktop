// 1D barcodes as module strings ("1" = bar, "0" = space) and SVG. Tables from ISO/IEC 15417 (Code 128),
// ISO/IEC 16388 (Code 39) and ISO/IEC 15420 (EAN/UPC); checked against JsBarcode in tests/barcode.test.ts.
import { ToolError } from "../../core/types";

const L = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
];
const G = [
  "0100111",
  "0110011",
  "0011011",
  "0100001",
  "0011101",
  "0111001",
  "0000101",
  "0010001",
  "0001001",
  "0010111",
];
const R = L.map((p) => [...p].map((b) => (b === "1" ? "0" : "1")).join(""));
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

/** GS1 check digit: weights 3,1,3… from the right of the digits given. */
export function gs1Check(digits: string) {
  let s = 0;
  for (let i = 0; i < digits.length; i++) s += +digits[digits.length - 1 - i]! * (i % 2 ? 1 : 3);
  return String((10 - (s % 10)) % 10);
}

/** Digits for an EAN/UPC of `n` digits: add the check digit, or verify the one given. */
export function gtin(raw: string, n: number, what: string) {
  const d = raw.replace(/[\s-]/g, "");
  if (!/^\d+$/.test(d) || (d.length !== n && d.length !== n - 1))
    throw new ToolError(`${what} takes ${n - 1} digits (the check digit is added) or ${n} digits.`);
  const want = gs1Check(d.slice(0, n - 1));
  if (d.length === n && d[n - 1] !== want) throw new ToolError(`The check digit should be ${want}, not ${d[n - 1]}.`);
  return d.slice(0, n - 1) + want;
}

export type Bars = { bits: string; guards?: number[]; text: string; textParts?: [string, number, number][] };

export function ean13(raw: string): Bars {
  const d = gtin(raw, 13, "EAN-13");
  const par = PARITY[+d[0]!]!;
  let bits = "101";
  for (let i = 1; i <= 6; i++) bits += (par[i - 1] === "L" ? L : G)[+d[i]!]!;
  bits += "01010";
  for (let i = 7; i <= 12; i++) bits += R[+d[i]!]!;
  bits += "101";
  return {
    bits,
    guards: [0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94],
    text: d,
    textParts: [
      [d[0]!, -7, 0],
      [d.slice(1, 7), 3, 45],
      [d.slice(7), 50, 92],
    ],
  };
}

export function ean8(raw: string): Bars {
  const d = gtin(raw, 8, "EAN-8");
  const bits =
    "101" +
    [...d.slice(0, 4)].map((c) => L[+c]).join("") +
    "01010" +
    [...d.slice(4)].map((c) => R[+c]).join("") +
    "101";
  return {
    bits,
    guards: [0, 1, 2, 31, 32, 33, 34, 35, 64, 65, 66],
    text: d,
    textParts: [
      [d.slice(0, 4), 3, 31],
      [d.slice(4), 36, 64],
    ],
  };
}

export function upcA(raw: string): Bars {
  const d = gtin(raw, 12, "UPC-A");
  const e = ean13("0" + d);
  // UPC-A keeps the first and last digit's bars long and prints those digits outside the symbol.
  const guards = [
    ...e.guards!,
    ...Array.from({ length: 7 }, (_, i) => 3 + i),
    ...Array.from({ length: 7 }, (_, i) => 85 + i),
  ];
  return {
    bits: e.bits,
    guards,
    text: d,
    textParts: [
      [d[0]!, -7, 0],
      [d.slice(1, 6), 10, 45],
      [d.slice(6, 11), 50, 85],
      [d[11]!, 95, 102],
    ],
  };
}

const C128 = (
  "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 " +
  "123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 " +
  "232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 " +
  "313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 " +
  "111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 " +
  "111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 " +
  "114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112"
).split(" ");
export const CODE128_TABLE = C128;
const widths = (w: string) => [...w].map((n, i) => (i % 2 ? "0" : "1").repeat(+n)).join("");

/** Code 128: digit-only text of even length uses set C (two digits a symbol), anything else set B (ASCII 32–126). */
export function code128(text: string): Bars {
  if (!text) throw new ToolError("Type something to encode.");
  if (text.length > 80) throw new ToolError("Code 128 is for up to 80 characters.");
  let vals: number[];
  if (/^(\d\d)+$/.test(text)) vals = [105, ...text.match(/\d\d/g)!.map(Number)];
  else {
    const bad = [...text].find((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) > 126);
    if (bad !== undefined)
      throw new ToolError(`Code 128 here takes plain ASCII letters, digits and symbols ("${bad}" isn't one).`);
    vals = [104, ...[...text].map((c) => c.charCodeAt(0) - 32)];
  }
  const check = vals.reduce((a, v, i) => a + v * (i || 1), 0) % 103;
  return { bits: [...vals, check, 106].map((v) => widths(C128[v]!)).join(""), text };
}

const C39_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. *$/+%";
const C39 = (
  "000110100 100100001 001100001 101100000 000110001 100110000 001110000 000100101 100100100 001100100 " +
  "100001001 001001001 101001000 000011001 100011000 001011000 000001101 100001100 001001100 000011100 " +
  "100000011 001000011 101000010 000010011 100010010 001010010 000000111 100000110 001000110 000010110 " +
  "110000001 011000001 111000000 010010001 110010000 011010000 010000101 110000100 011000100 010010100 " +
  "010101000 010100010 010001010 000101010"
).split(" ");
/** Code 39: digits, capitals, space and - . $ / + %, framed by *; wide bars are 3 modules. */
export function code39(raw: string): Bars {
  const text = raw.toUpperCase();
  if (!text) throw new ToolError("Type something to encode.");
  if (text.length > 40) throw new ToolError("Code 39 is for up to 40 characters.");
  const bad = [...text].find((c) => c === "*" || !C39_CHARS.includes(c));
  if (bad !== undefined)
    throw new ToolError(`Code 39 takes digits, capital letters, space and - . $ / + % ("${bad}" isn't one).`);
  const sym = (c: string) =>
    [...C39[C39_CHARS.indexOf(c)]!].map((w, i) => (i % 2 ? "0" : "1").repeat(w === "1" ? 3 : 1)).join("");
  return { bits: [...("*" + text + "*")].map(sym).join("0"), text };
}

/** Bars as SVG: one path, `x` px a module, a quiet zone of 10 modules, digits under the symbol. */
export function barsSvg(b: Bars, x = 2, h = 80, text = true) {
  const quiet = 10;
  const font = 11 * (x / 1.5);
  const tall = h + (b.guards ? font * 0.5 : 0);
  const guard = new Set(b.guards ?? []);
  let d = "";
  for (let i = 0; i < b.bits.length;) {
    if (b.bits[i] !== "1") {
      i++;
      continue;
    }
    let j = i;
    while (b.bits[j] === "1" && guard.has(j) === guard.has(i)) j++;
    d += `M${(quiet + i) * x} 0h${(j - i) * x}v${guard.has(i) ? tall : h}h${-(j - i) * x}z`;
    i = j;
  }
  const W = (b.bits.length + 2 * quiet) * x;
  const H = (text ? h + font * 1.2 : h) + 2 * x;
  const label = !text
    ? ""
    : b.textParts
      ? b.textParts
          .map(
            ([s, a, z]) =>
              `<text x="${(quiet + (a + z) / 2) * x}" y="${h + font}" text-anchor="middle" textLength="${Math.max(1, (z - a - 2) * x)}" lengthAdjust="spacing">${s}</text>`,
          )
          .join("")
      : `<text x="${W / 2}" y="${h + font}" text-anchor="middle">${b.text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 ${-x} ${W} ${H}"><rect x="0" y="${-x}" width="${W}" height="${H}" fill="#fff"/><path fill="#000" d="${d}"/><g font-family="'OCR-B', 'Consolas', monospace" font-size="${font}" fill="#000">${label}</g></svg>`;
}
