import { memFile } from "../../core/bytes";
import { fmtBytes, fmtInt } from "../../core/format";
import type { ByteFile, Stat, ToolDef } from "../../core/types";
import { detect, extFits, isText } from "../_lib/filetype";

/** Bits of information per byte, 0–8: 7.9+ is compressed or encrypted, under 5 is text or raw data. */
export function entropy(b: Uint8Array) {
  if (!b.length) return 0;
  const n = new Array<number>(256).fill(0);
  for (const x of b) n[x]!++;
  let h = 0;
  for (const c of n) if (c) h -= (c / b.length) * Math.log2(c / b.length);
  return h;
}

const def: ToolDef<ByteFile, Stat[]> = {
  id: "file-inspector",
  name: "File Inspector",
  category: "Files",
  template: "inspect",
  keywords: [
    "file info",
    "file details",
    "inspect file",
    "file properties",
    "encoding",
    "line endings",
    "entropy",
    "binary or text",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Everything about one file in a glance: its real type, exact size, whether it's text or binary, and for text the encoding, line endings, lines and longest line. It also says whether the data looks compressed or encrypted.",
  inspect: { accept: [], exts: [], hint: "Any file. Big files are sampled, not read whole." },
  async run(f) {
    const sample = await f.read(0, 1 << 20);
    const kind = detect(sample);
    const text = kind.family !== "image" && kind.family !== "archive" && isText(sample);
    const h = entropy(sample);
    const out: Stat[] = [
      { label: "Name", value: f.name },
      { label: "Size", value: `${fmtBytes(f.size)} (${fmtInt(f.size)} bytes)` },
      { label: "Type", value: kind.type + (extFits(f.name, kind) ? "" : ` (the name says otherwise)`) },
      { label: "MIME", value: kind.mime },
      { label: "Content", value: text ? "Text" : "Binary" },
      {
        label: "Randomness",
        value: `${h.toFixed(2)} of 8 bits per byte: ${
          h > 7.9 ? "compressed or encrypted" : h > 6 ? "packed data (media, code)" : "plain data or text"
        }${f.size > sample.length ? " (first 1 MB)" : ""}`,
      },
    ];
    if (text) {
      const bom = sample[0] === 0xef && sample[1] === 0xbb && sample[2] === 0xbf;
      const s = new TextDecoder().decode(sample).replace(/^\uFEFF/, "");
      const crlf = (s.match(/\r\n/g) ?? []).length;
      const lf = (s.match(/(?<!\r)\n/g) ?? []).length;
      const lines = s.split(/\r?\n/);
      const longest = Math.max(...lines.map((l) => l.length));
      const nonAscii = /[\u0080-\uffff]/.test(s);
      out.push(
        { label: "Encoding", value: bom ? "UTF-8 with BOM" : nonAscii ? "UTF-8" : "ASCII (also valid UTF-8)" },
        {
          label: "Line endings",
          value:
            !crlf && !lf
              ? "none (one line)"
              : crlf && lf
                ? `mixed: ${fmtInt(crlf)} Windows, ${fmtInt(lf)} Unix`
                : crlf
                  ? "Windows (CRLF)"
                  : "Unix (LF)",
        },
        {
          label: f.size > sample.length ? "Lines (first 1 MB)" : "Lines",
          value: fmtInt(s.endsWith("\n") ? lines.length - 1 : lines.length),
        },
        { label: "Longest line", value: `${fmtInt(longest)} characters` },
        { label: "Tabs", value: s.includes("\t") ? "yes" : "no" },
        { label: "Ends with a newline", value: s.endsWith("\n") ? "yes" : "no" },
      );
    }
    out.push({
      label: "First bytes",
      value: [...sample.subarray(0, 16)].map((x) => x.toString(16).padStart(2, "0")).join(" ") || "(empty)",
    });
    return out;
  },
  examples: [
    {
      name: "a Windows text file",
      input: memFile("notes.txt", "one\r\ntwo\r\nthree four\r\n"),
      expect: (r) =>
        r.find((s) => s.label === "Line endings")!.value === "Windows (CRLF)" &&
        r.find((s) => s.label === "Lines")!.value === "3" &&
        r.find((s) => s.label === "Longest line")!.value === "10 characters",
    },
    {
      name: "a PNG is binary",
      input: memFile("a.png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 1, 2, 3])),
      expect: (r) => r.find((s) => s.label === "Content")!.value === "Binary" && r[2]!.value === "PNG image",
    },
    {
      name: "edge: UTF-8 with a BOM and accents",
      input: memFile("é.csv", "\uFEFFnom,âge\nRené,30\n"),
      expect: (r) => r.find((s) => s.label === "Encoding")!.value === "UTF-8 with BOM",
    },
    {
      name: "edge: empty file",
      input: memFile("e", ""),
      expect: (r) => r.find((s) => s.label === "First bytes")!.value === "(empty)",
    },
  ],
};
export default def;
