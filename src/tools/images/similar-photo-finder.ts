import { fmtBytes, fmtInt } from "../../core/format";
import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

type Opt = { match: "close" | "similar" | "loose" };

/** A photo's fingerprint from the engine (crates/engine/src/formats.rs): a 64-bit difference hash and sharpness. */
export interface Print {
  index: number;
  name: string;
  size: number;
  hash: string;
  sharp: number;
  w: number;
  h: number;
}

/** How many of the 64 bits two lookalikes may differ in. */
export const BITS: Record<Opt["match"], number> = { close: 5, similar: 10, loose: 14 };

function bitsApart(a: string, b: string) {
  let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

/** Groups of lookalike photos (same shape, fingerprints close), each with the one to keep first: the sharpest,
 * then the biggest. Groups that free the most space come first. */
export function lookalikes(rows: Print[], maxBits: number): Print[][] {
  const parent = rows.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i]!)));
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i]!;
      const b = rows[j]!;
      // A crop or a turned copy isn't a lookalike.
      if (Math.abs(a.w / a.h - b.w / b.h) > 0.03 * (a.w / a.h)) continue;
      if (bitsApart(a.hash, b.hash) <= maxBits) parent[root(j)] = root(i);
    }
  const by = new Map<number, Print[]>();
  rows.forEach((r, i) => by.set(root(i), [...(by.get(root(i)) ?? []), r]));
  const waste = (g: Print[]) => g.slice(1).reduce((s, p) => s + p.size, 0);
  return [...by.values()]
    .filter((g) => g.length > 1)
    .map((g) => [...g].sort((a, b) => b.sharp - a.sharp || b.w * b.h - a.w * a.h))
    .sort((a, b) => waste(b) - waste(a));
}

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "similar-photo-finder",
  name: "Similar Photo Finder",
  category: "Images",
  template: "file",
  keywords: [
    "similar photos",
    "burst shots",
    "near duplicate photos",
    "free up storage",
    "blurry photos",
    "clean gallery",
  ],
  io: { in: "image[]", out: "none" },
  platforms: ["windows", "android"],
  options: {
    defaults: { match: "similar" },
    fields: [
      {
        key: "match",
        label: "How alike",
        type: "segmented",
        choices: [
          ["close", "Nearly the same"],
          ["similar", "Similar"],
          ["loose", "Loosely alike"],
        ],
      },
    ],
  },
  about:
    "Finds photos that look almost the same, like bursts, retakes and resaved copies, even when their files differ. For each set it suggests the sharpest one to keep and how much space the rest take. Nothing is deleted; it tells you which to remove.",
  file: {
    accept: ["image/jpeg", "image/png", "image/webp"],
    exts: ["jpg", "jpeg", "png", "webp", "bmp", "gif", "tif", "tiff"],
    reject: "Not a photo. Pick JPG, PNG or WebP.",
    noun: ["photo", "photos"],
    verb: ["Comparing", "Find lookalikes"],
    hint: "Pick many photos, like a whole camera folder (select all in the picker).",
    hand: "compared on this phone",
    many: true,
  },
  async run(input, o, ctx) {
    if (input.files.length < 2) throw new ToolError("Pick at least two photos.");
    const r = await runJob("photo-prints", input, {}, ctx.signal);
    const rows = JSON.parse(r.text ?? "[]") as Print[];
    const g = lookalikes(rows, BITS[o.match] ?? BITS.similar);
    const freed = g.reduce((s, x) => s + x.slice(1).reduce((t, p) => t + p.size, 0), 0);
    const text = g.length
      ? [
          `${fmtInt(g.length)} ${g.length === 1 ? "set" : "sets"} of lookalike photos; removing the extras frees ${fmtBytes(freed)}.`,
          ...g.map(
            (x, i) =>
              `\n${i + 1}. ${x.length} photos\n   keep: ${x[0]!.name} (sharpest)\n${x
                .slice(1)
                .map((p) => `   extra: ${p.name} (${fmtBytes(p.size)})`)
                .join("\n")}`,
          ),
        ].join("\n")
      : `No lookalikes among ${fmtInt(rows.length)} photos.`;
    return { outputs: [], errors: r.errors, text };
  },
  examples: [
    {
      name: "a blurred copy groups with the sharp one, which is kept (tests/files-tools.test.ts)",
      input: { files: [] },
    },
    { name: "edge: a crop with another shape isn't a lookalike", input: { files: [] } },
    { name: "invalid: one photo alone asks for at least two", input: { files: [] } },
  ],
};
export default def;
