import type { ToolDef } from "../../core/types";
import { parseCsv, sniff } from "../_lib/csv";
import { writeCsv } from "../_lib/table";

type D = "auto" | "," | ";" | "\t" | "|";
type Opt = { from: D; to: Exclude<D, "auto">; decimal: boolean };
const CHOICES: [string, string][] = [
  [",", "Comma"],
  [";", "Semicolon"],
  ["\t", "Tab"],
  ["|", "Pipe"],
];

const def: ToolDef<string, string, Opt> = {
  id: "csv-delimiter-converter",
  name: "CSV Delimiter Converter",
  category: "Data",
  template: "converter",
  keywords: ["change csv delimiter", "semicolon to comma", "comma to semicolon", "european csv", "pipe delimited"],
  io: { in: "csv", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "Switch a CSV between comma, semicolon, tab and pipe separators. Values are re-quoted for the new separator, and decimal commas can become points (or back) for European spreadsheets.",
  options: {
    defaults: { from: "auto", to: ";", decimal: false },
    fields: [
      { key: "from", label: "From", type: "select", choices: [["auto", "Detect"], ...CHOICES] },
      { key: "to", label: "To", type: "select", choices: CHOICES },
      { key: "decimal", label: "Swap decimal comma and point in numbers", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const from = o.from === "auto" || !o.from ? sniff(text) : o.from;
    const to = CHOICES.some(([c]) => c === o.to) ? o.to : ",";
    let rows = parseCsv(text, from);
    if (o.decimal)
      rows = rows.map((r) =>
        r.map((v) =>
          /^-?\d+,\d+$/.test(v.trim()) ? v.replace(",", ".") : /^-?\d+\.\d+$/.test(v.trim()) ? v.replace(".", ",") : v,
        ),
      );
    return writeCsv(rows, to);
  },
  examples: [
    { name: "comma to semicolon", input: "a,b\n1,x;y", expect: 'a;b\n1;"x;y"' },
    {
      name: "edge: European to comma with decimal points",
      input: "item;price\npen;1,50",
      opts: { to: ",", decimal: true },
      expect: "item,price\npen,1.50",
    },
    { name: "edge: to tab", input: "a,b\n1,2", opts: { to: "\t" }, expect: "a\tb\n1\t2" },
  ],
};
export default def;
