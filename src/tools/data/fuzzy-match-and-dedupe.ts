import { ToolError, type ToolDef } from "../../core/types";
import { col, readTable, writeCsv } from "../_lib/table";

type Opt = { column: string; threshold: number; mode: "groups" | "dedupe" };

/** Lower case, no accents or punctuation, words in A–Z order: "Lima, Ana" and "ana lima" match. */
export const normal = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .sort()
    .join(" ");

/** 1 − edit distance ÷ the longer length. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  const m = a.length;
  const n = b.length;
  if (!m || !n) return 0;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++)
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[n]! / Math.max(m, n);
}

const def: ToolDef<string, string, Opt> = {
  id: "fuzzy-match-and-dedupe",
  name: "Fuzzy Match & Dedupe",
  category: "Data",
  template: "text",
  keywords: [
    "fuzzy match",
    "fuzzy dedupe",
    "similar names",
    "near duplicates",
    "typo duplicates",
    "clean company names",
  ],
  io: { in: "csv", out: "csv" },
  platforms: ["windows", "android"],
  about:
    'Find rows whose value in a column is nearly the same: typos, different case, accents, punctuation or word order ("Acme Ltd.", "ACME ltd", "Ltd Acme"). See the groups with how alike they are, or keep the first row of each group.',
  options: {
    defaults: { column: "1", threshold: 85, mode: "groups" },
    fields: [
      { key: "column", label: "Column", type: "text", placeholder: "name or number" },
      { key: "threshold", label: "How alike", type: "slider", min: 50, max: 100, step: 1, ends: ["Loose", "Exact"] },
      {
        key: "mode",
        label: "Show",
        type: "segmented",
        choices: [
          ["groups", "Groups"],
          ["dedupe", "Without near repeats"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { head, rows } = readTable(text);
    const c = col(head, o.column);
    if (rows.length > 5000) throw new ToolError("Up to 5,000 rows at a time: every row is compared with every other.");
    const t = Math.min(100, Math.max(50, Number(o.threshold) || 85)) / 100;
    const keys = rows.map((r) => normal(r[c] ?? ""));
    const parent = rows.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
    const best = new Map<number, number>();
    for (let i = 0; i < rows.length; i++)
      for (let j = i + 1; j < rows.length; j++) {
        if (!keys[i] || !keys[j]) continue;
        const a = keys[i]!;
        const b = keys[j]!;
        if (Math.min(a.length, b.length) / Math.max(a.length, b.length) < t) continue;
        const s = similarity(a, b);
        if (s >= t) {
          parent[find(j)] = find(i);
          best.set(j, Math.max(best.get(j) ?? 0, s));
        }
      }
    const groups = new Map<number, number[]>();
    rows.forEach((_, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), i]));
    if (o.mode === "dedupe") return writeCsv([head, ...rows.filter((_, i) => find(i) === i)]);
    const multi = [...groups.values()].filter((g) => g.length > 1);
    let g = 0;
    return writeCsv([
      ["group", "match", "row", ...head],
      ...multi.flatMap((ids) => {
        g++;
        return ids.map((i) => [
          String(g),
          i === ids[0] ? "first" : `${Math.round((best.get(i) ?? 1) * 100)}%`,
          String(i + 2),
          ...rows[i]!,
        ]);
      }),
    ]);
  },
  examples: [
    {
      name: "company names",
      input: "company,city\nAcme Ltd.,Pune\nGlobex,Goa\nACME ltd,Mumbai\nLtd Acme,Pune\nGlobe X,Delhi",
      expect:
        "group,match,row,company,city\n1,first,2,Acme Ltd.,Pune\n1,100%,4,ACME ltd,Mumbai\n1,100%,5,Ltd Acme,Pune\n2,first,3,Globex,Goa\n2,86%,6,Globe X,Delhi",
    },
    {
      name: "edge: keep the first of each group",
      input: "n\nJosé\njose\nAna",
      opts: { mode: "dedupe" },
      expect: "n\nJosé\nAna",
    },
    { name: "invalid: unknown column", input: "a\n1", opts: { column: "b" }, error: 'no column "b"' },
  ],
};
export default def;
