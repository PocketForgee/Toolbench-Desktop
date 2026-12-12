// A picture's format and pixel size from its first bytes, without decoding it.
// Covers JPEG, PNG, GIF, WebP, BMP, TIFF, ICO, AVIF/HEIC (ispe box) and SVG.

export interface ImgSize {
  format: string;
  width: number;
  height: number;
  /** Bits per pixel or per channel when the header says. */
  depth?: string;
  /** More than one frame (animated GIF/WebP/PNG). */
  animated?: boolean;
}

const be16 = (b: Uint8Array, i: number) => (b[i]! << 8) | b[i + 1]!;
const le16 = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8);
const be32 = (b: Uint8Array, i: number) => ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0;
const le32 = (b: Uint8Array, i: number) => (b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16) | (b[i + 3]! << 24)) >>> 0;
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));

export function imageSize(b: Uint8Array): ImgSize | null {
  if (b.length < 12) return null;
  // PNG: IHDR straight after the signature; acTL before IDAT means animated.
  if (be32(b, 0) === 0x89504e47 && ascii(b, 12, 4) === "IHDR") {
    const animated = findPngChunk(b, "acTL");
    const colour = ["grey", "", "RGB", "palette", "grey + alpha", "", "RGBA"][b[25]!] ?? "";
    return { format: "PNG", width: be32(b, 16), height: be32(b, 20), depth: `${b[24]}-bit ${colour}`.trim(), animated };
  }
  if (ascii(b, 0, 3) === "GIF") {
    return { format: "GIF", width: le16(b, 6), height: le16(b, 8), animated: countGifFrames(b) > 1 };
  }
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") {
    const kind = ascii(b, 12, 4);
    if (kind === "VP8X" && b.length >= 30)
      return {
        format: "WebP",
        width: 1 + (b[24]! | (b[25]! << 8) | (b[26]! << 16)),
        height: 1 + (b[27]! | (b[28]! << 8) | (b[29]! << 16)),
        animated: (b[20]! & 2) !== 0,
      };
    if (kind === "VP8L" && b.length >= 25) {
      const v = le32(b, 21);
      return { format: "WebP (lossless)", width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 };
    }
    if (kind === "VP8 " && b.length >= 30)
      return { format: "WebP", width: le16(b, 26) & 0x3fff, height: le16(b, 28) & 0x3fff };
    return null;
  }
  if (b[0] === 0x42 && b[1] === 0x4d && b.length >= 26) {
    const h = le32(b, 22) | 0; // negative height: stored top-down
    return { format: "BMP", width: le32(b, 18) | 0, height: Math.abs(h), depth: `${le16(b, 28)}-bit` };
  }
  if (b[0] === 0xff && b[1] === 0xd8) return jpegSize(b);
  if ((ascii(b, 0, 4) === "II*\0" || ascii(b, 0, 4) === "MM\0*") && b.length >= 8) return tiffSize(b);
  if (le16(b, 0) === 0 && le16(b, 2) === 1 && le16(b, 4) > 0) {
    // ICO: the largest entry; 0 in the directory means 256.
    let best = { width: 0, height: 0 };
    for (let i = 0; i < le16(b, 4) && 6 + i * 16 + 2 <= b.length; i++) {
      const w = b[6 + i * 16] || 256;
      const h = b[7 + i * 16] || 256;
      if (w * h > best.width * best.height) best = { width: w, height: h };
    }
    return { format: `ICO (${le16(b, 4)} size${le16(b, 4) === 1 ? "" : "s"})`, ...best };
  }
  if (ascii(b, 4, 4) === "ftyp") {
    const brand = ascii(b, 8, 4);
    const format = brand.startsWith("avi") ? "AVIF" : /hei|hev|mif1|msf1/.test(brand) ? "HEIC" : null;
    if (!format) return null;
    for (let i = 8; i + 20 <= b.length; i++)
      if (ascii(b, i, 4) === "ispe") return { format, width: be32(b, i + 8), height: be32(b, i + 12) };
    return { format, width: 0, height: 0 };
  }
  const head = new TextDecoder().decode(b.subarray(0, 2048));
  const svg = /<svg\b[^>]*>/i.exec(head);
  if (svg) {
    const attr = (n: string) => new RegExp(`\\b${n}\\s*=\\s*["']?([\\d.]+)`, "i").exec(svg[0])?.[1];
    const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(svg[0]);
    return {
      format: "SVG (vector)",
      width: Math.round(Number(attr("width") ?? vb?.[1] ?? 0)),
      height: Math.round(Number(attr("height") ?? vb?.[2] ?? 0)),
    };
  }
  return null;
}

function findPngChunk(b: Uint8Array, name: string) {
  for (let i = 8; i + 8 <= b.length;) {
    const t = ascii(b, i + 4, 4);
    if (t === name) return true;
    if (t === "IDAT") return false;
    i += 12 + be32(b, i);
  }
  return false;
}

function countGifFrames(b: Uint8Array) {
  let n = 0;
  for (let i = 13; i + 1 < b.length && n < 2; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9) n++;
  return n;
}

function jpegSize(b: Uint8Array): ImgSize | null {
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1]!;
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) || m === 0xff) {
      i += m === 0xff ? 1 : 2;
      continue;
    }
    // SOF0–SOF15 except DHT (C4), JPG (C8) and DAC (CC).
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      const comps = b[i + 9]!;
      return {
        format: m === 0xc2 ? "JPEG (progressive)" : "JPEG",
        width: be16(b, i + 7),
        height: be16(b, i + 5),
        depth: comps === 4 ? "CMYK" : comps === 1 ? "grey" : `${b[i + 4]}-bit`,
      };
    }
    i += 2 + be16(b, i + 2);
  }
  return null;
}

function tiffSize(b: Uint8Array): ImgSize | null {
  const le = b[0] === 0x49;
  const u16 = (i: number) => (le ? le16(b, i) : be16(b, i));
  const u32 = (i: number) => (le ? le32(b, i) : be32(b, i));
  const ifd = u32(4);
  if (ifd + 2 > b.length) return null;
  let width = 0;
  let height = 0;
  for (let k = 0; k < u16(ifd); k++) {
    const e = ifd + 2 + k * 12;
    if (e + 12 > b.length) break;
    const v = u16(e + 2) === 3 ? u16(e + 8) : u32(e + 8);
    if (u16(e) === 256) width = v;
    if (u16(e) === 257) height = v;
  }
  return { format: "TIFF", width, height };
}

/** "16:9", or the nearest common ratio marked "≈". */
export function ratioText(w: number, h: number): string {
  const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
  const d = g(w, h) || 1;
  if (w / d <= 50 && h / d <= 50) return `${w / d}:${h / d}`;
  const common: [number, number][] = [
    [1, 1],
    [4, 3],
    [3, 2],
    [16, 10],
    [16, 9],
    [21, 9],
    [5, 4],
    [3, 4],
    [2, 3],
    [9, 16],
    [4, 5],
  ];
  const r = w / h;
  const [a, b] = common.reduce((best, c) => (Math.abs(c[0] / c[1] - r) < Math.abs(best[0] / best[1] - r) ? c : best));
  return `≈ ${a}:${b} (${r.toFixed(3)})`;
}
