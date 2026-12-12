import { memFile } from "../../core/bytes";
import { ToolError, type ByteFile, type ToolDef } from "../../core/types";
import { int } from "../_lib/random";

type Opt = { offset: number; width: number; length: string };

/** What a file is by its first bytes, whatever its name says. */
export function magic(b: Uint8Array): string {
  const hex = (n: number) => [...b.subarray(0, n)].map((x) => x.toString(16).padStart(2, "0")).join("");
  const ascii = (o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
  const sigs: [boolean, string][] = [
    [hex(3) === "ffd8ff", "JPEG image"],
    [hex(8) === "89504e470d0a1a0a", "PNG image"],
    [ascii(0, 4) === "GIF8", "GIF image"],
    [ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP", "WebP image"],
    [ascii(0, 4) === "RIFF" && ascii(8, 4) === "WAVE", "WAV audio"],
    [ascii(0, 4) === "RIFF" && ascii(8, 4) === "AVI ", "AVI video"],
    [ascii(4, 4) === "ftyp", `MP4 / ISO media (${ascii(8, 4).trim()})`],
    [ascii(0, 5) === "%PDF-", `PDF ${ascii(5, 3)}`],
    [hex(4) === "504b0304", "ZIP archive (also DOCX, XLSX, APK, JAR, EPUB)"],
    [hex(6) === "377abcaf271c", "7-Zip archive"],
    [ascii(0, 4) === "Rar!", "RAR archive"],
    [hex(2) === "1f8b", "gzip"],
    [hex(3) === "425a68", "bzip2"],
    [hex(6) === "fd377a585a00", "xz"],
    [hex(4) === "28b52ffd", "Zstandard"],
    [ascii(257, 5) === "ustar", "tar archive"],
    [ascii(0, 3) === "ID3" || hex(2) === "fffb", "MP3 audio"],
    [ascii(0, 4) === "fLaC", "FLAC audio"],
    [ascii(0, 4) === "OggS", "Ogg"],
    [hex(4) === "1a45dfa3", "Matroska / WebM"],
    [hex(4) === "7f454c46", "ELF executable"],
    [ascii(0, 2) === "MZ", "Windows executable (EXE/DLL)"],
    [hex(4) === "cafebabe", "Java class or Mach-O fat binary"],
    [ascii(0, 4) === "dex\n", "Android DEX"],
    [ascii(0, 16) === "SQLite format 3\0", "SQLite database"],
    [hex(4) === "00010000" || ascii(0, 4) === "true", "TrueType font"],
    [ascii(0, 4) === "OTTO", "OpenType font (CFF)"],
    [ascii(0, 4) === "wOFF", "WOFF font"],
    [ascii(0, 4) === "wOF2", "WOFF2 font"],
    [hex(4) === "d0cf11e0", "Old Office document (DOC, XLS, PPT, MSI)"],
    [ascii(0, 5) === "<?xml", "XML"],
    [/^\s*<svg/i.test(ascii(0, 64)), "SVG"],
    [hex(3) === "efbbbf", "UTF-8 text with BOM"],
    [hex(2) === "fffe" || hex(2) === "feff", "UTF-16 text"],
  ];
  return sigs.find(([ok]) => ok)?.[1] ?? "unknown (no known signature)";
}

export function dump(b: Uint8Array, start: number, width: number) {
  const digits = Math.max(8, (start + b.length).toString(16).length);
  const lines: string[] = [];
  for (let i = 0; i < b.length; i += width) {
    const row = b.subarray(i, i + width);
    const hex = [...row]
      .map((x, k) => x.toString(16).padStart(2, "0") + (k % 8 === 7 && k < width - 1 ? "  " : " "))
      .join("");
    const pad = width * 3 + Math.floor((width - 1) / 8) - hex.length;
    const text = [...row].map((x) => (x >= 0x20 && x < 0x7f ? String.fromCharCode(x) : ".")).join("");
    lines.push(`${(start + i).toString(16).padStart(digits, "0")}  ${hex}${" ".repeat(Math.max(0, pad))} |${text}|`);
  }
  return lines.join("\n");
}

const def: ToolDef<ByteFile, string, Opt> = {
  id: "hex-viewer",
  name: "Hex Viewer",
  category: "Developer",
  template: "inspect",
  keywords: ["hex viewer", "hex dump", "binary viewer", "file signature", "magic bytes", "xxd"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Shows any file's bytes as hex and text, like xxd, and tells what the file really is from its first bytes, whatever its name says. Big files open a page at a time.",
  inspect: { accept: [], exts: [], hint: "Any file. Only the part you look at is read." },
  options: {
    defaults: { offset: 0, width: 16, length: "4096" },
    fields: [
      { key: "offset", label: "Start at byte", type: "number", min: 0 },
      {
        key: "width",
        label: "Bytes per row",
        type: "segmented",
        choices: [
          [8, "8"],
          [16, "16"],
          [32, "32"],
        ],
      },
      {
        key: "length",
        label: "Show",
        type: "chips",
        choices: [
          ["1024", "1 KB"],
          ["4096", "4 KB"],
          ["65536", "64 KB"],
        ],
      },
    ],
  },
  async run(f, o) {
    const size = Number.isFinite(f.size) && f.size >= 0 ? Math.floor(f.size) : 0;
    if (!size) return "This file is empty.";
    const offset = int(o.offset, 0, Number.MAX_SAFE_INTEGER, 0);
    if (offset >= size) throw new ToolError(`The file has ${size.toLocaleString("en")} bytes; start below that.`);
    const width = [8, 16, 32].includes(Number(o.width)) ? Number(o.width) : 16;
    const len = ["1024", "4096", "65536"].includes(String(o.length)) ? Number(o.length) : 4096;
    const head = await f.read(0, 512);
    const b = offset === 0 ? head.subarray(0, len) : await f.read(offset, len);
    const end = offset + b.length;
    return [
      `Type: ${magic(head)}`,
      `Bytes ${offset.toLocaleString("en")}–${(end - 1).toLocaleString("en")} of ${size.toLocaleString("en")}${end < size ? " (raise Start at byte to see more)" : ""}`,
      "",
      dump(b, offset, width),
    ].join("\n");
  },
  examples: [
    {
      name: "a short text file",
      input: memFile("hi.txt", "Hello, world!\n"),
      opts: { width: 8 },
      expect:
        "Type: unknown (no known signature)\nBytes 0–13 of 14\n\n00000000  48 65 6c 6c 6f 2c 20 77  |Hello, w|\n00000008  6f 72 6c 64 21 0a        |orld!.|",
    },
    {
      name: "edge: a PNG is recognised by its bytes",
      input: memFile("photo.jpg", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13])),
      expect: (s) => s.startsWith("Type: PNG image\n") && s.includes("00000000  89 50 4e 47 0d 0a 1a 0a  00 00 00 0d"),
    },
    { name: "edge: empty file", input: memFile("e", ""), expect: "This file is empty." },
    {
      name: "invalid: start past the end",
      input: memFile("x", "abc"),
      opts: { offset: 10 },
      error: "start below that",
    },
  ],
};
export default def;
