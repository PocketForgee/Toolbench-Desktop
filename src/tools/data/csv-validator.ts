import { ToolError, type ToolDef } from "../../core/types";
import { parseCsv, sniff } from "../_lib/csv";
import { kindOf } from "../_lib/table";

const NAMES: Record<string, string> = { ",": "comma", "\t": "tab", ";": "semicolon", "|": "pipe" };

const def: ToolDef<string, string, Record<string, never>> = {
  id: "csv-validator",
  name: "CSV Validator",
  category: "Data",
  template: "text",
  keywords: ["validate csv", "csv checker", "csv lint", "broken csv", "csv errors", "check csv file"],
  io: { in: "csv", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Check a CSV before you import it: an unclosed quote, rows with more or fewer cells than the header, blank or repeated column names, stray spaces in names, and columns that mix numbers with text. Each problem names its row.",
  async run(text) {
    if (!text.trim()) return "";
    const d = sniff(text);
    let rows: string[][];
    try {
      rows = parseCsv(text, d);
    } catch (e) {
      if (!(e instanceof ToolError)) throw e;
      const at = text.lastIndexOf('"');
      throw new ToolError(`${e.message} The last quote is on line ${text.slice(0, at).split("\n").length}.`);
    }
    const head = rows.shift() ?? [];
    const issues: string[] = [];
    head.forEach((h, i) => {
      if (!h.trim()) issues.push(`Column ${i + 1} has no name.`);
      else if (h !== h.trim()) issues.push(`Column "${h.trim()}" has spaces around its name.`);
    });
    const lower = head.map((h) => h.trim().toLowerCase()).filter(Boolean);
    for (const h of new Set(lower.filter((h, i) => lower.indexOf(h) !== i)))
      issues.push(`The column name "${h}" is used twice.`);
    let bad = 0;
    rows.forEach((r, i) => {
      if (r.length !== head.length && bad++ < 20)
        issues.push(
          `Row ${i + 2} has ${r.length} ${r.length === 1 ? "cell" : "cells"}, the header has ${head.length}.`,
        );
    });
    if (bad > 20) issues.push(`…and ${bad - 20} more rows with the wrong number of cells.`);
    head.forEach((h, i) => {
      const vals = rows.map((r) => r[i] ?? "");
      if (kindOf(vals) !== "text") return;
      const nums = vals.filter((v) => /^-?\d+(\.\d+)?$/.test(v.trim())).length;
      if (nums >= vals.length * 0.8 && nums < vals.length)
        issues.push(`Column "${h.trim() || i + 1}" is mostly numbers but has ${vals.length - nums} other values.`);
    });
    const summary = `${rows.length} ${rows.length === 1 ? "row" : "rows"}, ${head.length} ${head.length === 1 ? "column" : "columns"}, ${NAMES[d]}-separated.`;
    return issues.length
      ? `${issues.length} ${issues.length === 1 ? "problem" : "problems"} in ${summary}\n${issues.map((s) => `• ${s}`).join("\n")}`
      : `Valid CSV: ${summary}`;
  },
  examples: [
    { name: "valid", input: "id,name\n1,Ana\n2,Ravi", expect: "Valid CSV: 2 rows, 2 columns, comma-separated." },
    {
      name: "edge: ragged rows and a repeated name",
      input: "id;Name;name\n1;a\n2;b;c",
      expect:
        '2 problems in 2 rows, 3 columns, semicolon-separated.\n• The column name "name" is used twice.\n• Row 2 has 2 cells, the header has 3.',
    },
    { name: "invalid: an unclosed quote", input: 'a,b\n1,"two\n3,4', error: "line 2" },
  ],
};
export default def;
