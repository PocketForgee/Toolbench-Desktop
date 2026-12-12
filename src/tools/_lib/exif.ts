// EXIF (TIFF IFDs) inside JPEG APP1, PNG eXIf and WebP EXIF, plus a list of the other metadata blocks.
import { ToolError } from "../../core/types";

export type Tags = Map<string, string | number | number[]>;
export interface Meta {
  format: string;
  ifd0: Tags;
  exif: Tags;
  gps: Tags;
  other: string[];
  thumb: boolean;
}

const NAMES: Record<number, string> = {
  0x010e: "ImageDescription",
  0x010f: "Make",
  0x0110: "Model",
  0x0112: "Orientation",
  0x011a: "XResolution",
  0x011b: "YResolution",
  0x0128: "ResolutionUnit",
  0x0131: "Software",
  0x0132: "DateTime",
  0x013b: "Artist",
  0x8298: "Copyright",
  0x8769: "ExifIFD",
  0x8825: "GPSIFD",
  0x829a: "ExposureTime",
  0x829d: "FNumber",
  0x8822: "ExposureProgram",
  0x8827: "ISO",
  0x9003: "DateTimeOriginal",
  0x9004: "DateTimeDigitized",
  0x9010: "OffsetTime",
  0x9011: "OffsetTimeOriginal",
  0x9204: "ExposureBias",
  0x9207: "MeteringMode",
  0x9209: "Flash",
  0x920a: "FocalLength",
  0x927c: "MakerNote",
  0x9286: "UserComment",
  0xa001: "ColorSpace",
  0xa002: "Width",
  0xa003: "Height",
  0xa402: "ExposureMode",
  0xa403: "WhiteBalance",
  0xa405: "FocalLength35",
  0xa406: "SceneType",
  0xa420: "ImageUniqueID",
  0xa430: "OwnerName",
  0xa431: "BodySerial",
  0xa433: "LensMake",
  0xa434: "LensModel",
  0xa435: "LensSerial",
  0x0201: "ThumbOffset",
};
const GPS: Record<number, string> = {
  1: "LatRef",
  2: "Lat",
  3: "LonRef",
  4: "Lon",
  5: "AltRef",
  6: "Alt",
  7: "Time",
  0x0c: "SpeedRef",
  0x0d: "Speed",
  0x10: "DirRef",
  0x11: "Dir",
  0x1d: "Date",
};
const SIZES = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];

/** Reads a TIFF block (the body of an EXIF segment). */
export function readTiff(b: Uint8Array): Pick<Meta, "ifd0" | "exif" | "gps" | "thumb"> {
  if (b.length < 8) throw new ToolError("The EXIF block is cut short.");
  const le = b[0] === 0x49 && b[1] === 0x49;
  if (!le && !(b[0] === 0x4d && b[1] === 0x4d)) throw new ToolError("The EXIF block has no byte order mark.");
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u16 = (o: number) => dv.getUint16(o, le);
  const u32 = (o: number) => dv.getUint32(o, le);
  const seen = new Set<number>();
  const ifd = (at: number, names: Record<number, string>): [Tags, number] => {
    const tags: Tags = new Map();
    if (at < 8 || at + 2 > b.length || seen.has(at)) return [tags, 0];
    seen.add(at);
    const n = u16(at);
    for (let k = 0; k < n && at + 2 + k * 12 + 12 <= b.length; k++) {
      const e = at + 2 + k * 12;
      const tag = u16(e),
        type = u16(e + 2),
        count = u32(e + 4);
      const size = (SIZES[type] ?? 0) * count;
      if (!size || size > b.length) continue;
      const off = size <= 4 ? e + 8 : u32(e + 8);
      if (off + size > b.length) continue;
      const name = names[tag];
      if (!name) continue;
      let v: string | number | number[];
      if (type === 2)
        v = new TextDecoder()
          .decode(b.subarray(off, off + count))
          .replace(/\0+$/, "")
          .trim();
      else if (type === 7)
        v =
          tag === 0x9286
            ? new TextDecoder()
                .decode(b.subarray(off + 8, off + count))
                .replace(/\0+$/, "")
                .trim()
            : count;
      else {
        const vals: number[] = [];
        for (let i = 0; i < Math.min(count, 16); i++) {
          const o = off + i * SIZES[type]!;
          vals.push(
            type === 1
              ? b[o]!
              : type === 3
                ? u16(o)
                : type === 4
                  ? u32(o)
                  : type === 9
                    ? dv.getInt32(o, le)
                    : type === 5
                      ? u32(o) / (u32(o + 4) || 1)
                      : type === 10
                        ? dv.getInt32(o, le) / (dv.getInt32(o + 4, le) || 1)
                        : 0,
          );
        }
        v = vals.length === 1 ? vals[0]! : vals;
      }
      tags.set(name, v);
    }
    const next = at + 2 + n * 12 + 4 <= b.length ? u32(at + 2 + n * 12) : 0;
    return [tags, next];
  };
  const [ifd0, next] = ifd(u32(4), NAMES);
  const exif = typeof ifd0.get("ExifIFD") === "number" ? ifd(ifd0.get("ExifIFD") as number, NAMES)[0] : new Map();
  const gps = typeof ifd0.get("GPSIFD") === "number" ? ifd(ifd0.get("GPSIFD") as number, GPS)[0] : new Map();
  const thumb = next ? ifd(next, NAMES)[0].has("ThumbOffset") : false;
  return { ifd0, exif, gps, thumb };
}

const ascii = (b: Uint8Array, o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
const empty = (): Pick<Meta, "ifd0" | "exif" | "gps" | "thumb"> => ({
  ifd0: new Map(),
  exif: new Map(),
  gps: new Map(),
  thumb: false,
});

export function readMeta(b: Uint8Array): Meta {
  const other: string[] = [];
  let t = empty();
  const tiff = (x: Uint8Array) => {
    try {
      t = readTiff(x);
    } catch {
      other.push("EXIF block (damaged, can't be read)");
    }
  };
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let p = 2; p + 4 <= b.length;) {
      if (b[p] !== 0xff) break;
      const m = b[p + 1]!;
      if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) {
        p += 2;
        continue;
      }
      if (m === 0xda || m === 0xd9) break;
      const len = (b[p + 2]! << 8) | b[p + 3]!;
      const body = b.subarray(p + 4, p + 2 + len);
      if (m === 0xe1 && ascii(body, 0, 6) === "Exif\0\0") tiff(body.subarray(6));
      else if (m === 0xe1 && ascii(body, 0, 28) === "http://ns.adobe.com/xap/1.0/")
        other.push(`XMP block (${body.length.toLocaleString("en")} bytes)${xmpHint(body)}`);
      else if (m === 0xed) other.push("Photoshop / IPTC block (captions, keywords, credits)");
      else if (m === 0xe2 && ascii(body, 0, 11) === "ICC_PROFILE") other.push("Color profile (ICC)");
      else if (m === 0xfe) other.push(`Comment: ${new TextDecoder().decode(body).slice(0, 200)}`);
      p += 2 + len;
    }
    return { format: "JPEG", ...t, other };
  }
  if (ascii(b, 1, 3) === "PNG") {
    for (let p = 8; p + 8 <= b.length;) {
      const len = ((b[p]! << 24) | (b[p + 1]! << 16) | (b[p + 2]! << 8) | b[p + 3]!) >>> 0;
      const type = ascii(b, p + 4, 4);
      const body = b.subarray(p + 8, p + 8 + len);
      if (type === "eXIf") tiff(body);
      else if (type === "tEXt" || type === "iTXt" || type === "zTXt") {
        const key = ascii(body, 0, Math.max(0, body.indexOf(0)));
        if (key === "XML:com.adobe.xmp") other.push(`XMP block (${len.toLocaleString("en")} bytes)${xmpHint(body)}`);
        else
          other.push(
            `Text "${key}"${type === "tEXt" ? `: ${new TextDecoder().decode(body.subarray(key.length + 1)).slice(0, 200)}` : ""}`,
          );
      } else if (type === "iCCP") other.push("Color profile (ICC)");
      else if (type === "tIME") other.push("Last-modified time");
      if (type === "IEND") break;
      p += 12 + len;
    }
    return { format: "PNG", ...t, other };
  }
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") {
    for (let p = 12; p + 8 <= b.length;) {
      const type = ascii(b, p, 4);
      const len = (b[p + 4]! | (b[p + 5]! << 8) | (b[p + 6]! << 16) | (b[p + 7]! << 24)) >>> 0;
      const body = b.subarray(p + 8, p + 8 + len);
      if (type === "EXIF") tiff(ascii(body, 0, 6) === "Exif\0\0" ? body.subarray(6) : body);
      else if (type === "XMP ") other.push(`XMP block (${len.toLocaleString("en")} bytes)${xmpHint(body)}`);
      else if (type === "ICCP") other.push("Color profile (ICC)");
      p += 8 + len + (len & 1);
    }
    return { format: "WebP", ...t, other };
  }
  throw new ToolError("This isn't a JPEG, PNG or WebP photo.");
}

function xmpHint(body: Uint8Array) {
  const s = new TextDecoder().decode(body);
  const tool = /CreatorTool(?:="|>)([^"<]+)/.exec(s)?.[1];
  const hist = /stEvt:action/.test(s);
  return [tool ? `, made with ${tool}` : "", hist ? ", with an edit history" : ""].join("");
}

/** Decimal degrees from EXIF degrees, minutes, seconds and a N/S/E/W ref. */
export function coord(v: unknown, ref: unknown): number | undefined {
  if (!Array.isArray(v) || v.length < 3 || !v.every(Number.isFinite)) return undefined;
  const d = v[0]! + v[1]! / 60 + v[2]! / 3600;
  return ref === "S" || ref === "W" ? -d : d;
}
