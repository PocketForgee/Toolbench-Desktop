import { ToolError, type ToolDef } from "../../core/types";
import { col, cols, readTable, writeCsv } from "../_lib/table";

type Opt = { keep: string; drop: string; rename: string };

const def: ToolDef<string, string, Opt> = {
  id: "csv-column-editor",
  name: "CSV Column Editor",
  category: "Data",
  template: "text",
  keywords: ["remove csv columns", "reorder csv columns", "rename csv column", "select columns", "delete column csv"],
  io: { in: "csv", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "Choose which columns to keep and in what order, drop the ones you don't need, and rename any of them. Columns are named or numbered from 1.",
  options: {
    defaults: { keep: "", drop: "", rename: "" },
    fields: [
      {
        key: "keep",
        label: "Keep, in this order",
        type: "text",
        placeholder: "name, email, 3",
        hint: "Blank keeps all",
      },
      { key: "drop", label: "Drop", type: "text", placeholder: "notes, 5" },
      {
        key: "rename",
        label: "Rename (old = new, one per line)",
        type: "text",
        multiline: true,
        placeholder: "e-mail = email",
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { head, rows } = readTable(text);
    let order = String(o.keep ?? "").trim() ? cols(head, o.keep, "Keep") : head.map((_, i) => i);
    const drop = new Set(cols(head, o.drop, "Drop"));
    order = order.filter((i) => !drop.has(i));
    if (!order.length) throw new ToolError("That leaves no columns.");
    const names = [...head];
    for (const line of String(o.rename ?? "").split("\n")) {
      if (!line.trim()) continue;
      const eq = line.indexOf("=");
      if (eq < 0) throw new ToolError(`Write renames as old = new: "${line.trim()}".`);
      names[col(head, line.slice(0, eq), "Rename")] = line.slice(eq + 1).trim();
    }
    return writeCsv([order.map((i) => names[i]!), ...rows.map((r) => order.map((i) => r[i] ?? ""))]);
  },
  examples: [
    {
      name: "reorder and rename",
      input: "id,name,email\n1,Ana,a@x.co",
      opts: { keep: "email, name", rename: "email = mail" },
      expect: "mail,name\na@x.co,Ana",
    },
    { name: "edge: drop by number", input: "a,b,c\n1,2,3", opts: { drop: "2" }, expect: "a,c\n1,3" },
    { name: "invalid: unknown column", input: "a,b\n1,2", opts: { keep: "z" }, error: 'no column "z"' },
  ],
};
export default def;
