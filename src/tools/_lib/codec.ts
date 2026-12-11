// Shared encoders and decoders for the phase 3 developer tools. Every decoder throws a ToolError with a
// plain message on bad input; every encode/decode pair round-trips (tests/codec.test.ts).
import { ToolError } from "../../core/types";

const enc = new TextEncoder();
const strictUtf8 = new TextDecoder("utf-8", { fatal: true });

export const utf8 = (s: string) => enc.encode(s);

/** Bytes → text, refusing bytes that are not valid UTF-8 (so binary never shows as mojibake). */
export function fromUtf8(bytes: Uint8Array, what = "This"): string {
  try {
    return strictUtf8.decode(bytes);
  } catch {
    throw new ToolError(`${what} decodes to binary data, not text.`);
  }
}

// ---------- Base64 (RFC 4648 §4, §5) ----------
function bytesToBinary(b: Uint8Array) {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return s;
}

export function base64Encode(bytes: Uint8Array, urlSafe = false): string {
  const s = btoa(bytesToBinary(bytes));
  return urlSafe ? s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : s;
}

/** Accepts standard and URL-safe alphabets, missing padding and whitespace. */
export function base64Decode(text: string): Uint8Array {
  let s = text.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (/[^A-Za-z0-9+/=]/.test(s)) throw new ToolError("Not Base64: it may only hold A–Z, a–z, 0–9, + / (or - _) and =.");
  s = s.replace(/=+$/, "");
  if (s.length % 4 === 1) throw new ToolError("Not Base64: the length is off by one character.");
  s += "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ---------- Base32 (RFC 4648 §6) ----------
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Uint8Array): string {
  let out = "",
    bits = 0,
    value = 0;
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out + "=".repeat((8 - (out.length % 8)) % 8);
}

export function base32Decode(text: string): Uint8Array {
  const s = text.replace(/[\s=]+/g, "").toUpperCase();
  const out: number[] = [];
  let bits = 0,
    value = 0;
  for (const ch of s) {
    const v = B32.indexOf(ch);
    if (v < 0) throw new ToolError(`Not Base32: “${ch}” isn't in A–Z or 2–7.`);
    value = (value << 5) | v;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  if (bits >= 5) throw new ToolError("Not Base32: the length is wrong.");
  return new Uint8Array(out);
}

// ---------- Hex, binary, octal (bytes) ----------
export const hexEncode = (bytes: Uint8Array, sep = "", upper = false) => {
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(sep);
  return upper ? h.toUpperCase() : h;
};

export function hexDecode(text: string): Uint8Array {
  const s = text.replace(/0x/gi, "").replace(/[\s:,-]+/g, "");
  if (/[^0-9a-f]/i.test(s)) throw new ToolError("Not hex: use 0–9 and a–f only.");
  if (s.length % 2) throw new ToolError("Not hex: there is an odd number of digits.");
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** Bytes written in base 2 or 8, one group per byte. */
export const radixEncode = (bytes: Uint8Array, radix: 2 | 8) =>
  Array.from(bytes, (b) => b.toString(radix).padStart(radix === 2 ? 8 : 3, "0")).join(" ");

export function radixDecode(text: string, radix: 2 | 8): Uint8Array {
  const name = radix === 2 ? "binary" : "octal";
  const digits = radix === 2 ? /^[01]+$/ : /^[0-7]+$/;
  let groups = text
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean);
  // "0100100001101001" with no spaces: split into bytes.
  if (radix === 2 && groups.length === 1 && groups[0]!.length > 8 && groups[0]!.length % 8 === 0)
    groups = groups[0]!.match(/.{8}/g)!;
  return new Uint8Array(
    groups.map((g) => {
      if (!digits.test(g)) throw new ToolError(`Not ${name}: “${g.slice(0, 12)}” has other digits.`);
      const n = parseInt(g, radix);
      if (n > 255) throw new ToolError(`Not ${name}: “${g}” is more than one byte (255).`);
      return n;
    }),
  );
}

// ---------- Code points ----------
export const codePoints = (s: string) => Array.from(s, (c) => c.codePointAt(0)!);

export function fromCodePoints(nums: number[]): string {
  for (const n of nums)
    if (!Number.isInteger(n) || n < 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff))
      throw new ToolError(`${n} isn't a Unicode code point (0 to 1,114,111, outside the surrogates).`);
  return nums.map((n) => String.fromCodePoint(n)).join("");
}

// ---------- HTML entities ----------
// The HTML 4 named entities (the ones people meet in practice) plus &apos;. Numeric references cover the rest.
const NAMED: Record<string, number> = {
  quot: 34,
  amp: 38,
  apos: 39,
  lt: 60,
  gt: 62,
  nbsp: 160,
  iexcl: 161,
  cent: 162,
  pound: 163,
  curren: 164,
  yen: 165,
  brvbar: 166,
  sect: 167,
  uml: 168,
  copy: 169,
  ordf: 170,
  laquo: 171,
  not: 172,
  shy: 173,
  reg: 174,
  macr: 175,
  deg: 176,
  plusmn: 177,
  sup2: 178,
  sup3: 179,
  acute: 180,
  micro: 181,
  para: 182,
  middot: 183,
  cedil: 184,
  sup1: 185,
  ordm: 186,
  raquo: 187,
  frac14: 188,
  frac12: 189,
  frac34: 190,
  iquest: 191,
  Agrave: 192,
  Aacute: 193,
  Acirc: 194,
  Atilde: 195,
  Auml: 196,
  Aring: 197,
  AElig: 198,
  Ccedil: 199,
  Egrave: 200,
  Eacute: 201,
  Ecirc: 202,
  Euml: 203,
  Igrave: 204,
  Iacute: 205,
  Icirc: 206,
  Iuml: 207,
  ETH: 208,
  Ntilde: 209,
  Ograve: 210,
  Oacute: 211,
  Ocirc: 212,
  Otilde: 213,
  Ouml: 214,
  times: 215,
  Oslash: 216,
  Ugrave: 217,
  Uacute: 218,
  Ucirc: 219,
  Uuml: 220,
  Yacute: 221,
  THORN: 222,
  szlig: 223,
  agrave: 224,
  aacute: 225,
  acirc: 226,
  atilde: 227,
  auml: 228,
  aring: 229,
  aelig: 230,
  ccedil: 231,
  egrave: 232,
  eacute: 233,
  ecirc: 234,
  euml: 235,
  igrave: 236,
  iacute: 237,
  icirc: 238,
  iuml: 239,
  eth: 240,
  ntilde: 241,
  ograve: 242,
  oacute: 243,
  ocirc: 244,
  otilde: 245,
  ouml: 246,
  divide: 247,
  oslash: 248,
  ugrave: 249,
  uacute: 250,
  ucirc: 251,
  uuml: 252,
  yacute: 253,
  thorn: 254,
  yuml: 255,
  OElig: 338,
  oelig: 339,
  Scaron: 352,
  scaron: 353,
  Yuml: 376,
  fnof: 402,
  circ: 710,
  tilde: 732,
  Alpha: 913,
  Beta: 914,
  Gamma: 915,
  Delta: 916,
  Epsilon: 917,
  Zeta: 918,
  Eta: 919,
  Theta: 920,
  Iota: 921,
  Kappa: 922,
  Lambda: 923,
  Mu: 924,
  Nu: 925,
  Xi: 926,
  Omicron: 927,
  Pi: 928,
  Rho: 929,
  Sigma: 931,
  Tau: 932,
  Upsilon: 933,
  Phi: 934,
  Chi: 935,
  Psi: 936,
  Omega: 937,
  alpha: 945,
  beta: 946,
  gamma: 947,
  delta: 948,
  epsilon: 949,
  zeta: 950,
  eta: 951,
  theta: 952,
  iota: 953,
  kappa: 954,
  lambda: 955,
  mu: 956,
  nu: 957,
  xi: 958,
  omicron: 959,
  pi: 960,
  rho: 961,
  sigmaf: 962,
  sigma: 963,
  tau: 964,
  upsilon: 965,
  phi: 966,
  chi: 967,
  psi: 968,
  omega: 969,
  thetasym: 977,
  upsih: 978,
  piv: 982,
  ensp: 8194,
  emsp: 8195,
  thinsp: 8201,
  zwnj: 8204,
  zwj: 8205,
  lrm: 8206,
  rlm: 8207,
  ndash: 8211,
  mdash: 8212,
  lsquo: 8216,
  rsquo: 8217,
  sbquo: 8218,
  ldquo: 8220,
  rdquo: 8221,
  bdquo: 8222,
  dagger: 8224,
  Dagger: 8225,
  bull: 8226,
  hellip: 8230,
  permil: 8240,
  prime: 8242,
  Prime: 8243,
  lsaquo: 8249,
  rsaquo: 8250,
  oline: 8254,
  frasl: 8260,
  euro: 8364,
  image: 8465,
  weierp: 8472,
  real: 8476,
  trade: 8482,
  alefsym: 8501,
  larr: 8592,
  uarr: 8593,
  rarr: 8594,
  darr: 8595,
  harr: 8596,
  crarr: 8629,
  lArr: 8656,
  uArr: 8657,
  rArr: 8658,
  dArr: 8659,
  hArr: 8660,
  forall: 8704,
  part: 8706,
  exist: 8707,
  empty: 8709,
  nabla: 8711,
  isin: 8712,
  notin: 8713,
  ni: 8715,
  prod: 8719,
  sum: 8721,
  minus: 8722,
  lowast: 8727,
  radic: 8730,
  prop: 8733,
  infin: 8734,
  ang: 8736,
  and: 8743,
  or: 8744,
  cap: 8745,
  cup: 8746,
  int: 8747,
  there4: 8756,
  sim: 8764,
  cong: 8773,
  asymp: 8776,
  ne: 8800,
  equiv: 8801,
  le: 8804,
  ge: 8805,
  sub: 8834,
  sup: 8835,
  nsub: 8836,
  sube: 8838,
  supe: 8839,
  oplus: 8853,
  otimes: 8855,
  perp: 8869,
  sdot: 8901,
  lceil: 8968,
  rceil: 8969,
  lfloor: 8970,
  rfloor: 8971,
  lang: 9001,
  rang: 9002,
  loz: 9674,
  spades: 9824,
  clubs: 9827,
  hearts: 9829,
  diams: 9830,
};

/** Escapes the five characters that matter in HTML; with `all`, every non-ASCII character too. */
export function htmlEncode(s: string, all = false): string {
  const basic = s.replace(
    /[&<>"']/g,
    (c) => `&${({ "&": "amp", "<": "lt", ">": "gt", '"': "quot", "'": "#39" } as Record<string, string>)[c]};`,
  );
  return all ? basic.replace(/[\u{80}-\u{10FFFF}]/gu, (c) => `&#${c.codePointAt(0)};`) : basic;
}

/** Decodes named (HTML 4 set) and numeric references. Unknown names stay as written, like browsers do. */
export function htmlDecode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);/gi, (m, ref: string) => {
    if (ref[0] === "#") {
      const n = ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "�";
    }
    const n = NAMED[ref];
    return n === undefined ? m : String.fromCodePoint(n);
  });
}

// ---------- Punycode (RFC 3492) ----------
const BASE = 36,
  TMIN = 1,
  TMAX = 26,
  SKEW = 38,
  DAMP = 700,
  INITIAL_BIAS = 72,
  INITIAL_N = 128;

function adapt(delta: number, numPoints: number, first: boolean) {
  delta = first ? Math.floor(delta / DAMP) : delta >> 1;
  delta += Math.floor(delta / numPoints);
  let k = 0;
  while (delta > ((BASE - TMIN) * TMAX) >> 1) {
    delta = Math.floor(delta / (BASE - TMIN));
    k += BASE;
  }
  return k + Math.floor(((BASE - TMIN + 1) * delta) / (delta + SKEW));
}
const digit = (d: number) => String.fromCharCode(d + 22 + 75 * +(d < 26));

export function punyEncode(input: string): string {
  const cps = codePoints(input);
  let out = cps
    .filter((c) => c < 0x80)
    .map((c) => String.fromCharCode(c))
    .join("");
  const b = out.length;
  let h = b;
  if (b) out += "-";
  let n = INITIAL_N,
    delta = 0,
    bias = INITIAL_BIAS;
  while (h < cps.length) {
    const m = Math.min(...cps.filter((c) => c >= n));
    delta += (m - n) * (h + 1);
    n = m;
    for (const c of cps) {
      if (c < n) delta++;
      if (c === n) {
        let q = delta;
        for (let k = BASE; ; k += BASE) {
          const t = k <= bias ? TMIN : k >= bias + TMAX ? TMAX : k - bias;
          if (q < t) break;
          out += digit(t + ((q - t) % (BASE - t)));
          q = Math.floor((q - t) / (BASE - t));
        }
        out += digit(q);
        bias = adapt(delta, h + 1, h === b);
        delta = 0;
        h++;
      }
    }
    delta++;
    n++;
  }
  return out;
}

export function punyDecode(input: string): string {
  const bad = () => new ToolError(`“${input}” isn't valid Punycode.`);
  const out: number[] = [];
  const last = input.lastIndexOf("-");
  for (let j = 0; j < Math.max(0, last); j++) {
    if (input.charCodeAt(j) >= 0x80) throw bad();
    out.push(input.charCodeAt(j));
  }
  let n = INITIAL_N,
    bias = INITIAL_BIAS,
    i = 0;
  for (let p = last > 0 ? last + 1 : 0; p < input.length;) {
    const oldi = i;
    for (let w = 1, k = BASE; ; k += BASE) {
      if (p >= input.length) throw bad();
      const c = input.charCodeAt(p++);
      const d = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : BASE;
      if (d >= BASE) throw bad();
      i += d * w;
      const t = k <= bias ? TMIN : k >= bias + TMAX ? TMAX : k - bias;
      if (d < t) break;
      w *= BASE - t;
      if (w > 0x10ffff * BASE) throw bad();
    }
    bias = adapt(i - oldi, out.length + 1, oldi === 0);
    n += Math.floor(i / (out.length + 1));
    i %= out.length + 1;
    if (n > 0x10ffff) throw bad();
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

/** Domain (or email) to ASCII: each non-ASCII label becomes xn--…, lower-cased as IDNA does. */
export function toAsciiDomain(s: string): string {
  return s.replace(/[^@\s/:]+/g, (host) =>
    host
      .split(".")
      .map((l) => (/[\u0080-\uffff]/.test(l) ? "xn--" + punyEncode(l.normalize("NFC").toLowerCase()) : l))
      .join("."),
  );
}
export function toUnicodeDomain(s: string): string {
  return s.replace(/xn--[a-z0-9-]+/gi, (l) => punyDecode(l.slice(4).toLowerCase()));
}
