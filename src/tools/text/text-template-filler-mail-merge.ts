import { ToolError, type ToolDef } from "../../core/types";
import { parseCsv } from "../_lib/csv";

type Opt = { data: string; between: "line" | "rule" | "none" };

const FIELD = /\{\{\s*([^{}|]+?)\s*(?:\|\s*([^{}]*?)\s*)?\}\}/g;

const def: ToolDef<string, string, Opt> = {
  id: "text-template-filler-mail-merge",
  name: "Text Template Filler (mail merge)",
  category: "Text & writing",
  template: "text",
  keywords: ["mail merge", "fill template", "placeholders", "bulk messages", "personalize text", "csv to letters"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Write a template with {{name}} placeholders, paste a table of names (CSV, the first row is the headings) and get one copy per row. {{city|Mumbai}} fills in Mumbai when the cell is empty.",
  options: {
    defaults: { data: 'name,amount,due\nAsha,"₹1,200",15 Jan\nRavi,₹850,20 Jan', between: "rule" },
    fields: [
      { key: "data", label: "Data (CSV with headings)", type: "text", multiline: true },
      {
        key: "between",
        label: "Between copies",
        type: "segmented",
        choices: [
          ["rule", "--- line"],
          ["line", "Blank line"],
          ["none", "Nothing"],
        ],
      },
    ],
  },
  async run(tpl, o) {
    if (!tpl.trim()) return "";
    const rows = parseCsv(typeof o.data === "string" ? o.data : "");
    if (rows.length < 2) throw new ToolError("Add the data: a heading row, then one row per copy.");
    const head = rows[0]!.map((h) => h.trim().toLocaleLowerCase());
    const missing = [
      ...new Set(
        [...tpl.matchAll(FIELD)]
          .filter((m) => m[2] === undefined && !head.includes(m[1]!.toLocaleLowerCase()))
          .map((m) => m[1]!),
      ),
    ];
    if (missing.length)
      throw new ToolError(`{{${missing[0]}}} has no column in the data. Columns: ${head.join(", ")}.`);
    const docs = rows.slice(1).map((r) =>
      tpl.replace(FIELD, (_, k: string, dflt?: string) => {
        const i = head.indexOf(k.toLocaleLowerCase());
        const v = i < 0 ? "" : (r[i] ?? "");
        return v.trim() ? v : (dflt ?? "");
      }),
    );
    return docs.join(o.between === "none" ? "\n" : o.between === "line" ? "\n\n" : "\n\n---\n\n");
  },
  examples: [
    {
      name: "a payment reminder for each row",
      input: "Hi {{name}}, your payment of {{amount}} is due on {{ due }}.",
      opts: { data: 'name,amount,due\nAsha,"₹1,200",15 Jan\nRavi,₹850,20 Jan' },
      expect:
        "Hi Asha, your payment of ₹1,200 is due on 15 Jan.\n\n---\n\nHi Ravi, your payment of ₹850 is due on 20 Jan.",
    },
    {
      name: "edge: default for an empty cell or a missing column",
      input: "{{Name}} from {{city|Pune}}",
      opts: { data: "name,city\nAsha,\nRavi,Goa", between: "none" },
      expect: "Asha from Pune\nRavi from Goa",
    },
    {
      name: "invalid: unknown placeholder",
      input: "Dear {{nmae}}",
      opts: { data: "name\nAsha" },
      error: "{{nmae}} has no column",
    },
    { name: "invalid: no rows", input: "Hi {{name}}", opts: { data: "name" }, error: "Add the data" },
  ],
};
export default def;
