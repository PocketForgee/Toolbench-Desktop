import type { ToolDef } from "../../core/types";
import { readTable, writeCsv } from "../_lib/table";

type Opt = { trim: boolean; spaces: boolean; empty: boolean; dupes: boolean; header: boolean; pad: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "csv-cleaner",
  name: "CSV Cleaner",
  category: "Data",
  template: "text",
  keywords: ["clean csv", "tidy csv", "trim spaces csv", "remove empty rows", "fix csv", "remove duplicates csv"],
  io: { in: "csv", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "Tidy a table in one go: trim spaces around values, squeeze double spaces, drop empty and repeated rows, give every column a unique name, and even out rows with too many or too few cells. Writes plain comma-separated CSV.",
  options: {
    defaults: { trim: true, spaces: true, empty: true, dupes: false, header: true, pad: true },
    fields: [
      { key: "trim", label: "Trim spaces around values", type: "toggle" },
      { key: "spaces", label: "Squeeze runs of spaces to one", type: "toggle" },
      { key: "empty", label: "Drop empty rows", type: "toggle" },
      { key: "dupes", label: "Drop repeated rows", type: "toggle" },
      { key: "header", label: "Fix column names (blank, repeated)", type: "toggle" },
      { key: "pad", label: "Even out ragged rows", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const t = readTable(text);
    const fix = (v: string) => {
      let s = o.trim ? v.trim() : v;
      if (o.spaces) s = s.replace(/[ \t\u00a0]{2,}/g, " ");
      return s;
    };
    let head = t.head.map(fix);
    if (o.header) {
      const seen = new Map<string, number>();
      head = head.map((h, i) => {
        const base = h || `Column ${i + 1}`;
        const n = (seen.get(base.toLowerCase()) ?? 0) + 1;
        seen.set(base.toLowerCase(), n);
        return n > 1 ? `${base} ${n}` : base;
      });
    }
    let rows = t.rows.map((r) => r.map(fix));
    if (o.pad)
      rows = rows.map((r) =>
        r.length > head.length && r.slice(head.length).every((v) => !v.trim()) ? r.slice(0, head.length) : r,
      );
    if (o.empty) rows = rows.filter((r) => r.some((v) => v.trim()));
    if (o.dupes) {
      const seen = new Set<string>();
      rows = rows.filter((r) => {
        const k = JSON.stringify(r);
        return seen.has(k) ? false : (seen.add(k), true);
      });
    }
    return writeCsv([head, ...rows]);
  },
  examples: [
    {
      name: "spaces, blanks and a missing name",
      input: " name ,,city\n Ana  Lima , x ,Pune \n,,\n",
      expect: "name,Column 2,city\nAna Lima,x,Pune",
    },
    {
      name: "edge: duplicates dropped, semicolons in",
      input: "a;b\n1;2\n1;2\n3;4",
      opts: { dupes: true },
      expect: "a,b\n1,2\n3,4",
    },
    { name: "invalid: an open quote", input: 'a\n"x', error: "never closed" },
  ],
};
export default def;
