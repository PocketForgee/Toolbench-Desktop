import { memFile, readAll } from "../../core/bytes";
import type { ByteFile, PreviewBox, ToolDef } from "../../core/types";
import { advance, cmap, metrics, names, outline, readFont, type Font } from "../_lib/font";
import { int } from "../_lib/random";
import { svgSrc } from "../_lib/svg";

type Opt = { start: number };
const PAGE = 240;

const BLOCKS: [number, number, string][] = [
  [0x20, 0x7f, "Basic Latin"],
  [0xa0, 0x24f, "Latin accents"],
  [0x370, 0x3ff, "Greek"],
  [0x400, 0x4ff, "Cyrillic"],
  [0x590, 0x5ff, "Hebrew"],
  [0x600, 0x6ff, "Arabic"],
  [0x900, 0x97f, "Devanagari"],
  [0x980, 0x9ff, "Bengali"],
  [0xa80, 0xaff, "Gujarati"],
  [0xb80, 0xbff, "Tamil"],
  [0xc00, 0xc7f, "Telugu"],
  [0xe00, 0xe7f, "Thai"],
  [0x1e00, 0x1eff, "Vietnamese"],
  [0x2000, 0x206f, "Punctuation"],
  [0x20a0, 0x20cf, "Currency"],
  [0x2190, 0x21ff, "Arrows"],
  [0x2200, 0x22ff, "Math"],
  [0x2500, 0x259f, "Box drawing"],
  [0x3040, 0x30ff, "Kana"],
  [0x4e00, 0x9fff, "CJK"],
  [0xac00, 0xd7af, "Hangul"],
  [0xe000, 0xf8ff, "Private use (icons)"],
  [0x1f300, 0x1faff, "Emoji"],
];
const EMBED: Record<number, string> = {
  0: "installable",
  2: "restricted (can't be embedded)",
  4: "preview and print only",
  8: "editable",
};

let cache: { file: ByteFile; font: Font; chars: [number, number][] } | undefined;
async function load(f: ByteFile) {
  if (cache?.file !== f) {
    const font = await readFont(await readAll(f, 64 << 20, "font"));
    cache = { file: f, font, chars: [...cmap(font)].sort((a, b) => a[0] - b[0]) };
  }
  return cache;
}

export function glyphSvg(font: Font, gid: number, color = "currentColor") {
  const m = metrics(font);
  const w = Math.max(advance(font, gid), m.upm * 0.3);
  const top = Math.max(m.ascender, m.upm * 0.8);
  const h = top - Math.min(m.descender, -m.upm * 0.2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${-top} ${w} ${h}"><path transform="scale(1 -1)" fill="${color}" d="${outline(font, gid)}"/></svg>`;
}

const def: ToolDef<ByteFile, string, Opt> = {
  id: "font-glyph-viewer",
  name: "Font Glyph Viewer",
  category: "Design",
  template: "inspect",
  keywords: ["font viewer", "glyph viewer", "character map", "font info", "ttf viewer", "otf viewer", "icon font"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Opens a TTF, OTF or WOFF font and shows every character it draws, with its name, designer, licence, scripts covered and embedding rules. Tap a glyph to copy it as SVG.",
  inspect: {
    accept: ["font/*", "application/font-woff", "application/octet-stream"],
    exts: ["ttf", "otf", "ttc", "woff", "woff2"],
    hint: "A TTF, OTF or WOFF font file.",
  },
  options: {
    defaults: { start: 0 },
    fields: [{ key: "start", label: "Start at character number", type: "number", min: 0, step: PAGE }],
  },
  async run(f) {
    const { font, chars } = await load(f);
    const n = names(font);
    const m = metrics(font);
    const has = new Map<string, number>();
    for (const [c] of chars) {
      const b = BLOCKS.find(([s, e]) => c >= s && c <= e);
      if (b) has.set(b[2], (has.get(b[2]) ?? 0) + 1);
    }
    const lines = [
      `Family: ${n.get(16) ?? n.get(1) ?? "unnamed"}`,
      `Style: ${n.get(17) ?? n.get(2) ?? "Regular"}${m.weight ? ` (weight ${m.weight})` : ""}`,
      n.get(5) && `Version: ${n.get(5)!.replace(/^Version\s*/i, "")}`,
      (n.get(9) || n.get(8)) && `By: ${[n.get(9), n.get(8)].filter(Boolean).join(", ")}`,
      n.get(13) && `Licence: ${n.get(13)!.length > 160 ? n.get(13)!.slice(0, 157) + "…" : n.get(13)}`,
      n.get(14) && `Licence link: ${n.get(14)}`,
      `Outlines: ${font.flavor === "CFF" ? "PostScript (CFF)" : "TrueType"} in ${font.container}`,
      `Glyphs: ${m.glyphs.toLocaleString("en")}; characters: ${chars.length.toLocaleString("en")}; units per em: ${m.upm}`,
      m.embedding !== undefined && `Embedding: ${EMBED[m.embedding & 0xe] ?? "installable"}`,
      `Covers: ${[...has].map(([k, v]) => `${k} ${v}`).join(", ") || "no common scripts"}`,
      `Tables: ${[...font.tables.keys()].sort().join(", ")}`,
    ].filter(Boolean);
    return lines.join("\n");
  },
  preview(_, o, f): PreviewBox[] {
    if (cache?.file !== f) return [];
    const start = int(o.start, 0, cache.chars.length, 0);
    return cache.chars.slice(start, start + PAGE).map(([c, gid]) => ({
      src: svgSrc(glyphSvg(cache!.font, gid, "#2b2838")),
      label: `${String.fromCodePoint(c)} U+${c.toString(16).toUpperCase().padStart(4, "0")}`,
      copy: glyphSvg(cache!.font, gid),
      style: { minHeight: "56px", padding: "6px", backgroundColor: "#fff" },
    }));
  },
  examples: [
    {
      name: "a tiny two-letter font",
      input: memFile("Tiny.ttf", tinyFont()),
      expect:
        "Family: Tiny\nStyle: Regular\nOutlines: TrueType in TTF/OTF\nGlyphs: 3; characters: 2; units per em: 1000\nCovers: Basic Latin 2\nTables: cmap, glyf, head, hhea, hmtx, loca, maxp, name",
    },
    {
      name: "edge: outlines come out as SVG paths",
      input: memFile("Tiny.ttf", tinyFont()),
      expect: (s) =>
        s.startsWith("Family: Tiny") &&
        outline(cache!.font, 1) === "M0 0L500 0L500 700L0 700L0 0Z" &&
        outline(cache!.font, 2) === "M0 0L600 0Q300 900 0 0Z",
    },
    {
      name: "invalid: WOFF2 needs converting first",
      input: memFile("a.woff2", "wOF2\0\0\0\0\0\0\0\0\0\0"),
      error: "Font Converter",
    },
    { name: "invalid: not a font", input: memFile("a.ttf", "hello there, world"), error: "isn't a font" },
  ],
};
export default def;

/** A three-glyph TrueType font (.notdef, a square for A, a curved triangle for B), for the examples. */
function tinyFont(): Uint8Array {
  const be = (bytes: number, ...vals: number[]) =>
    vals.flatMap((v) =>
      bytes === 2 ? [(v >> 8) & 255, v & 255] : [(v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255],
    );
  const sq = [
    ...be(2, 1, 0, 0, 500, 700, 3),
    ...be(2, 0),
    1,
    1,
    1,
    1,
    ...be(2, 0, 500, 0, -500),
    ...be(2, 0, 0, 700, 0),
  ];
  const tri = [...be(2, 1, 0, 0, 600, 900, 2), ...be(2, 0), 1, 1, 0, ...be(2, 0, 600, -300), ...be(2, 0, 0, 900)];
  const glyf = [...sq, ...(sq.length % 2 ? [0] : []), ...tri, ...(tri.length % 2 ? [0] : [])];
  const a = sq.length + (sq.length % 2);
  const name = (s: string) => [...s].flatMap((c) => [0, c.charCodeAt(0)]);
  const nm = [...name("Tiny"), ...name("Regular")];
  const tables: Record<string, number[]> = {
    cmap: [],
    glyf,
    head: [
      ...be(4, 0x10000, 0x10000, 0, 0x5f0f3cf5),
      ...be(2, 0, 1000),
      ...new Array(16).fill(0),
      ...be(2, 0, 0, 600, 900, 0, 8, 2, 0, 0),
    ],
    hhea: [...be(4, 0x10000), ...be(2, 900, -100, 0), ...new Array(24).fill(0), ...be(2, 3)],
    hmtx: be(2, 500, 0, 500, 0, 600, 0),
    loca: be(2, 0, 0, a / 2, glyf.length / 2),
    maxp: [...be(4, 0x5000), ...be(2, 3)],
    name: [...be(2, 0, 2, 30, 3, 1, 0x409, 1, 8, 0, 3, 1, 0x409, 2, 14, 8), ...nm],
  };
  // cmap format 4: segments 'A'–'B' (delta to glyph 1) and the 0xFFFF end segment.
  tables.cmap = [
    ...be(2, 0, 1, 3, 1),
    ...be(4, 12),
    ...be(2, 4, 32, 0, 4, 4, 1, 0, 0x42, 0xffff, 0, 0x41, 0xffff, (1 - 0x41) & 0xffff, 1, 0, 0),
  ];
  const tags = Object.keys(tables).sort();
  const head = [...be(4, 0x10000), ...be(2, tags.length, 0, 0, 0)];
  let off = 12 + tags.length * 16;
  const dir: number[] = [],
    body: number[] = [];
  for (const t of tags) {
    const d = tables[t]!;
    dir.push(...[...t].map((c) => c.charCodeAt(0)), ...be(4, 0, off, d.length));
    body.push(...d, ...new Array((4 - (d.length % 4)) % 4).fill(0));
    off += d.length + ((4 - (d.length % 4)) % 4);
  }
  return new Uint8Array([...head, ...dir, ...body]);
}
