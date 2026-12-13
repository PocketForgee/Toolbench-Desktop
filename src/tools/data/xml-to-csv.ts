import { ToolError, type ToolDef } from "../../core/types";
import { attrsOf, isEl, parseXml, textOf, type El, type Node } from "../_lib/markup";
import { writeCsv } from "../_lib/table";

type Opt = { record: string };

const kids = (e: El) => e.kids.filter(isEl);
const text = (e: El): string =>
  e.kids
    .map((k: Node) => (isEl(k) ? text(k) : textOf(k)))
    .join("")
    .trim();

/** One record's values: its attributes as @name, child elements by path, repeated children joined with "; ". */
function flat(e: El, path: string, out: Map<string, string>) {
  for (const [k, v] of attrsOf(e.open)) out.set(`${path}@${k}`, v);
  const ch = kids(e);
  if (!ch.length) {
    if (path) out.set(path.replace(/\.$/, ""), text(e));
    return;
  }
  for (const c of ch) {
    const key = `${path}${c.open.name}`;
    if (!kids(c).length && !c.open.attrs.length) {
      const prev = out.get(key);
      out.set(key, prev === undefined ? text(c) : `${prev}; ${text(c)}`);
    } else flat(c, `${key}.`, out);
  }
}

const def: ToolDef<string, string, Opt> = {
  id: "xml-to-csv",
  name: "XML to CSV",
  category: "Data",
  template: "converter",
  keywords: ["xml to csv", "convert xml", "xml to spreadsheet", "xml to excel", "xml table"],
  io: { in: "text", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "Turn repeated XML records into CSV rows: each record's attributes (as @name) and child elements become columns, nested ones like address.city. The record element is found by itself, or you can name it.",
  options: {
    defaults: { record: "" },
    fields: [{ key: "record", label: "Record element", type: "text", placeholder: "blank: find it" }],
  },
  async run(src, o) {
    if (!src.trim()) return "";
    const { nodes } = parseXml(src);
    const root = nodes.find(isEl)!;
    const all: El[] = [];
    const walk = (e: El) => {
      all.push(e);
      kids(e).forEach(walk);
    };
    walk(root);
    let name = String(o.record ?? "").trim();
    if (!name) {
      // The element that repeats most under one parent.
      let best = 0;
      for (const e of all) {
        const counts = new Map<string, number>();
        for (const c of kids(e)) counts.set(c.open.name, (counts.get(c.open.name) ?? 0) + 1);
        for (const [n, k] of counts)
          if (k > best) {
            best = k;
            name = n;
          }
      }
      if (!name) name = root.open.name;
    }
    const recs = all.filter((e) => e.open.name === name);
    if (!recs.length) throw new ToolError(`There's no <${name}> element in this XML.`);
    const maps = recs.map((e) => {
      const m = new Map<string, string>();
      flat(e, "", m);
      if (!m.size) m.set(name, text(e));
      return m;
    });
    const head: string[] = [];
    for (const m of maps) for (const k of m.keys()) if (!head.includes(k)) head.push(k);
    return writeCsv([head, ...maps.map((m) => head.map((h) => m.get(h) ?? ""))]);
  },
  examples: [
    {
      name: "books",
      input:
        '<shop><book id="1"><title>Dune</title><price>9.5</price><tag>sf</tag><tag>classic</tag></book><book id="2"><title>Emma, a novel</title><author><name>Austen</name></author></book></shop>',
      expect: '@id,title,price,tag,author.name\n1,Dune,9.5,sf; classic,\n2,"Emma, a novel",,,Austen',
    },
    {
      name: "edge: named record, entities decoded",
      input: "<r><i>a &amp; b</i><i>c</i></r>",
      opts: { record: "i" },
      expect: "i\na & b\nc",
    },
    { name: "invalid: broken XML", input: "<a><b></a>", error: "doesn't match" },
  ],
};
export default def;
