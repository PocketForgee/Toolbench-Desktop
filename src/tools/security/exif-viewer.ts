import { memFile, readAll } from "../../core/bytes";
import type { ByteFile, ToolDef } from "../../core/types";
import { coord, readMeta } from "../_lib/exif";

const ORIENT = [
  "",
  "normal",
  "mirrored",
  "upside down",
  "upside down, mirrored",
  "turned and mirrored",
  "turned 90° right",
  "turned and mirrored",
  "turned 90° left",
];
const PROGRAM = [
  "",
  "manual",
  "auto",
  "aperture priority",
  "shutter priority",
  "creative",
  "action",
  "portrait",
  "landscape",
];
const fmt = (n: number, d = 1) => String(+n.toFixed(d));

export function describe(b: Uint8Array): string {
  const m = readMeta(b);
  const g = (k: string) => m.ifd0.get(k) ?? m.exif.get(k);
  const s = (k: string) => {
    const v = g(k);
    return typeof v === "string" && v ? v : undefined;
  };
  const n = (k: string) => {
    const v = g(k);
    return typeof v === "number" && Number.isFinite(v) ? v : undefined;
  };
  const lines: string[] = [];
  const add = (label: string, v: string | undefined) => v && lines.push(`${label}: ${v}`);
  const risks: string[] = [];

  const lat = coord(m.gps.get("Lat"), m.gps.get("LatRef"));
  const lon = coord(m.gps.get("Lon"), m.gps.get("LonRef"));
  if (lat !== undefined && lon !== undefined) {
    const alt = m.gps.get("Alt");
    risks.push(
      `the place it was taken: ${lat.toFixed(5)}, ${lon.toFixed(5)}${typeof alt === "number" ? `, ${Math.round(m.gps.get("AltRef") === 1 ? -alt : alt)} m high` : ""}`,
    );
  }
  for (const [k, what] of [
    ["BodySerial", "the camera's serial number"],
    ["LensSerial", "the lens serial number"],
    ["OwnerName", "the owner's name"],
    ["Artist", "the photographer's name"],
  ] as const)
    if (s(k)) risks.push(`${what} (${s(k)})`);
  lines.push(`Format: ${m.format}`);
  lines.push(risks.length ? `Shares: ${risks.join("; ")}` : "Location: none in this photo");
  lines.push("");
  add(
    "Camera",
    [s("Make"), s("Model")]
      .filter(Boolean)
      .join(" ")
      .replace(/^(\w+) \1/i, "$1") || undefined,
  );
  add("Lens", [s("LensMake"), s("LensModel")].filter(Boolean).join(" ") || undefined);
  const taken = s("DateTimeOriginal")?.replace(/^(\d{4}):(\d\d):(\d\d)/, "$1-$2-$3");
  add("Taken", taken && taken + (s("OffsetTimeOriginal") ? ` (UTC${s("OffsetTimeOriginal")})` : ""));
  add("Changed", s("DateTime")?.replace(/^(\d{4}):(\d\d):(\d\d)/, "$1-$2-$3"));
  const t = n("ExposureTime");
  add("Shutter", t ? (t < 1 ? `1/${Math.round(1 / t)} s` : `${fmt(t)} s`) : undefined);
  add("Aperture", n("FNumber") ? `f/${fmt(n("FNumber")!)}` : undefined);
  add("ISO", n("ISO")?.toString());
  add(
    "Focal length",
    n("FocalLength")
      ? `${fmt(n("FocalLength")!)} mm${n("FocalLength35") ? ` (${n("FocalLength35")} mm on full frame)` : ""}`
      : undefined,
  );
  add(
    "Exposure bias",
    n("ExposureBias") !== undefined && n("ExposureBias") !== 0
      ? `${n("ExposureBias")! > 0 ? "+" : ""}${fmt(n("ExposureBias")!, 2)} EV`
      : undefined,
  );
  add("Mode", PROGRAM[n("ExposureProgram") ?? 0] || undefined);
  add("Flash", n("Flash") !== undefined ? (n("Flash")! & 1 ? "fired" : "did not fire") : undefined);
  add("Size", n("Width") && n("Height") ? `${n("Width")} × ${n("Height")}` : undefined);
  add("Orientation", ORIENT[n("Orientation") ?? 0] || undefined);
  add("Software", s("Software"));
  add("Description", s("ImageDescription"));
  add("Copyright", s("Copyright"));
  add("Comment", s("UserComment"));
  if (m.exif.has("MakerNote")) lines.push(`Maker note: ${m.exif.get("MakerNote")} bytes of camera-specific data`);
  if (m.thumb) lines.push("Thumbnail: a small preview copy is embedded (it can show the photo before cropping)");
  if (m.other.length) lines.push("", "Other metadata:", ...m.other.map((o) => `- ${o}`));
  if (lines.length <= 3 && !m.other.length) lines.push("No camera details in this photo.");
  if (risks.length) lines.push("", "To share it safely, run it through EXIF Remover first.");
  return lines.join("\n");
}

/** A JPEG with an EXIF block, for the examples. Entries: [ifd, tag, type, value]. */
export function sampleJpeg(gps: boolean) {
  const out: number[] = [];
  const u16 = (v: number) => out.push(v >> 8, v & 255);
  // Big-endian TIFF: IFD0 at 8 with Make, Model, ExifIFD, GPSIFD; Exif IFD; GPS IFD; data after.
  const ifd0 = [
    [0x010f, 2, "Canon\0"],
    [0x0110, 2, "Canon EOS R6\0"],
  ] as const;
  const data: number[] = [];
  const tiff: number[] = [];
  const dataAt = 8 + 2 + 4 * 12 + 4 + (2 + 3 * 12 + 4) + (2 + 4 * 12 + 4);
  const put = (bytes: number[]) => {
    const at = dataAt + data.length;
    data.push(...bytes);
    return at;
  };
  const str = (s: string) => [...s].map((c) => c.charCodeAt(0));
  const rat = (...pairs: number[]) => pairs.flatMap((v) => [v >>> 24, (v >> 16) & 255, (v >> 8) & 255, v & 255]);
  const entry = (tag: number, type: number, count: number, value: number, inline = false) => {
    tiff.push(tag >> 8, tag & 255, type >> 8, type & 255, ...rat(count));
    tiff.push(...(inline ? [value >> 8, value & 255, 0, 0] : rat(value)));
  };
  tiff.push(0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 4);
  const exifAt = 8 + 2 + 4 * 12 + 4;
  const gpsAt = exifAt + 2 + 3 * 12 + 4;
  for (const [tag, type, v] of ifd0) entry(tag, type, v.length, put(str(v)));
  entry(0x8769, 4, 1, exifAt);
  entry(0x8825, 4, 1, gps ? gpsAt : 0);
  tiff.push(0, 0, 0, 0, 0, 3);
  entry(0x829a, 5, 1, put(rat(1, 250)));
  entry(0x829d, 5, 1, put(rat(28, 10)));
  entry(0x9003, 2, 20, put(str("2026:03:14 09:26:53\0")));
  tiff.push(0, 0, 0, 0, 0, 4);
  entry(1, 2, 2, 0x4e00, true);
  entry(2, 5, 3, put(rat(12, 1, 58, 1, 1758, 100)));
  entry(3, 2, 2, 0x4500, true);
  entry(4, 5, 3, put(rat(77, 1, 35, 1, 4044, 100)));
  tiff.push(0, 0, 0, 0, ...data);
  const body = [...str("Exif\0\0"), ...tiff];
  out.push(0xff, 0xd8, 0xff, 0xe1);
  u16(body.length + 2);
  out.push(...body, 0xff, 0xd9);
  return new Uint8Array(out);
}

const def: ToolDef<ByteFile, string> = {
  id: "exif-viewer",
  name: "EXIF Viewer",
  category: "Security",
  template: "inspect",
  keywords: ["exif viewer", "photo metadata", "photo location", "gps in photo", "camera info", "image metadata"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Shows what a photo carries besides the picture: where it was taken, camera and lens, settings, dates, serial numbers, software and edit history. Read on this phone; nothing is uploaded.",
  inspect: {
    accept: ["image/jpeg", "image/png", "image/webp"],
    exts: ["jpg", "jpeg", "png", "webp"],
    hint: "A JPG, PNG or WebP photo.",
  },
  async run(f) {
    return describe(await readAll(f, 64 << 20, "photo"));
  },
  examples: [
    {
      name: "a phone photo with its location",
      input: memFile("IMG_0001.jpg", sampleJpeg(true)),
      expect: (s) =>
        s.startsWith(
          "Format: JPEG\nShares: the place it was taken: 12.97155, 77.59457\n\nCamera: Canon EOS R6\nTaken: 2026-03-14 09:26:53\nShutter: 1/250 s\nAperture: f/2.8",
        ) && s.endsWith("run it through EXIF Remover first."),
    },
    {
      name: "edge: no location",
      input: memFile("a.jpg", sampleJpeg(false)),
      expect: (s) => s.includes("Location: none in this photo"),
    },
    {
      name: "edge: a bare JPEG",
      input: memFile("b.jpg", new Uint8Array([0xff, 0xd8, 0xff, 0xd9])),
      expect: (s) => s.endsWith("No camera details in this photo."),
    },
    { name: "invalid: not a photo", input: memFile("c.jpg", "hello"), error: "isn't a JPEG, PNG or WebP" },
  ],
};
export default def;
