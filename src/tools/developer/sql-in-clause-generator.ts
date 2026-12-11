import type { ToolDef } from "../../core/types";

type Opt = { quote: "auto" | "single" | "none"; column: string; dedupe: boolean; perLine: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "sql-in-clause-generator",
  name: "SQL IN Clause Generator",
  category: "Developer",
  template: "text",
  keywords: ["sql in", "in clause", "where in", "list to sql", "quote values", "ids to sql"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "A pasted list (one per line, or split by commas or tabs) as a SQL IN (…) list, quoted and escaped.",
  options: {
    defaults: { quote: "auto", column: "", dedupe: true, perLine: false },
    fields: [
      {
        key: "quote",
        label: "Quotes",
        type: "segmented",
        choices: [
          ["auto", "Auto"],
          ["single", "Always 'text'"],
          ["none", "Never"],
        ],
      },
      {
        key: "column",
        label: "Column (optional)",
        type: "text",
        placeholder: "user_id",
        hint: "Writes WHERE column IN (…)",
      },
      { key: "dedupe", label: "Drop repeats", type: "toggle" },
      { key: "perLine", label: "One value per line", type: "toggle" },
    ],
  },
  async run(text, o) {
    let vals = text
      .split(/\r?\n|,|\t/)
      .map((v) => v.trim())
      .filter(Boolean);
    if (!vals.length) return "";
    if (o.dedupe !== false) vals = [...new Set(vals)];
    // Numbers stay bare only when every value is a plain number (so '007' stays a string).
    const numeric = vals.every((v) => /^-?(0|[1-9]\d*)(\.\d+)?$/.test(v));
    const q = o.quote === "none" || (o.quote !== "single" && numeric);
    const items = vals.map((v) => (q ? v : `'${v.replace(/'/g, "''")}'`));
    const list = o.perLine === true ? `(\n  ${items.join(",\n  ")}\n)` : `(${items.join(", ")})`;
    const col = typeof o.column === "string" ? o.column.trim() : "";
    return col ? `WHERE ${col} IN ${list}` : `IN ${list}`;
  },
  examples: [
    { name: "numbers", input: "3\n1\n2\n3", expect: "IN (3, 1, 2)" },
    {
      name: "edge: text with quotes and a column",
      input: "O'Brien, Smith,  Lee",
      opts: { column: "last_name" },
      expect: "WHERE last_name IN ('O''Brien', 'Smith', 'Lee')",
    },
    {
      name: "edge: leading zeros stay text, one per line",
      input: "007\n42",
      opts: { perLine: true },
      expect: "IN (\n  '007',\n  '42'\n)",
    },
  ],
};
export default def;
