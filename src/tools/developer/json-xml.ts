import { ToolError, type ToolDef } from "../../core/types";
import { attrsOf, isEl, parseXml, textOf, type El } from "../_lib/markup";
import { htmlEncode } from "../_lib/codec";

type Opt = { mode: "auto" | "to-xml" | "to-json"; root: string; types: boolean };

// Conventions: attributes are "@name", text next to children or attributes is "#text",
// repeated children become an array.
function elToJson(el: El, types: boolean): unknown {
  const val = (s: string): unknown =>
    !types
      ? s
      : s === "true"
        ? true
        : s === "false"
          ? false
          : /^-?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?$/.test(s) && s.length < 16
            ? Number(s)
            : s;
  // No prototype: an element may be called __proto__.
  const obj: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const [k, v] of attrsOf(el.open)) obj[`@${k}`] = val(v);
  let text = "";
  const lists = new Set<string>();
  for (const k of el.kids) {
    if (isEl(k)) {
      const v = elToJson(k, types);
      const name = k.open.name;
      if (lists.has(name)) (obj[name] as unknown[]).push(v);
      else if (Object.hasOwn(obj, name)) {
        obj[name] = [obj[name], v];
        lists.add(name);
      } else obj[name] = v;
    } else text += textOf(k);
  }
  const t = text.trim();
  const keys = Object.keys(obj);
  if (!keys.length) return t === "" ? null : val(t);
  if (t) obj["#text"] = val(t);
  return obj;
}

const xmlName = (k: string) => {
  const n = k.replace(/[^\w.:-]/g, "_");
  return /^[A-Za-z_:]/.test(n) ? n : `_${n}`;
};
const esc = (v: unknown) => htmlEncode(String(v)).replace(/&#39;/g, "&apos;");

function jsonToXml(name: string, v: unknown, pad: string, out: string[]) {
  const tag = xmlName(name);
  if (Array.isArray(v)) {
    for (const x of v) jsonToXml(name, x, pad, out);
    return;
  }
  if (v === null || v === undefined) return void out.push(`${pad}<${tag}/>`);
  if (typeof v !== "object") return void out.push(`${pad}<${tag}>${esc(v)}</${tag}>`);
  const entries = Object.entries(v as object);
  const attrs = entries.filter(([k]) => k.startsWith("@")).map(([k, x]) => ` ${xmlName(k.slice(1))}="${esc(x)}"`);
  const text = entries.find(([k]) => k === "#text")?.[1];
  const kids = entries.filter(([k]) => !k.startsWith("@") && k !== "#text");
  if (!kids.length)
    return void out.push(
      text === undefined ? `${pad}<${tag}${attrs.join("")}/>` : `${pad}<${tag}${attrs.join("")}>${esc(text)}</${tag}>`,
    );
  out.push(`${pad}<${tag}${attrs.join("")}>`);
  if (text !== undefined) out.push(`${pad}  ${esc(text)}`);
  for (const [k, x] of kids) jsonToXml(k, x, pad + "  ", out);
  out.push(`${pad}</${tag}>`);
}

const def: ToolDef<string, string, Opt> = {
  id: "json-xml",
  name: "JSON ↔ XML",
  category: "Developer",
  template: "converter",
  keywords: ["json", "xml", "convert", "json to xml", "xml to json", "soap", "rss"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "JSON to XML and back. Attributes are @name, mixed text is #text, repeated tags become lists.",
  options: {
    defaults: { mode: "auto", root: "root", types: false },
    fields: [
      {
        key: "mode",
        label: "Direction",
        type: "segmented",
        choices: [
          ["auto", "Auto"],
          ["to-xml", "JSON → XML"],
          ["to-json", "XML → JSON"],
        ],
      },
      { key: "root", label: "Root tag", type: "text", placeholder: "root", when: (o) => o.mode !== "to-json" },
      { key: "types", label: "Read numbers and true/false", type: "toggle", when: (o) => o.mode !== "to-xml" },
    ],
  },
  async run(text, o) {
    const s = text.trim();
    if (!s) return "";
    const toJson = o.mode === "to-json" || (o.mode !== "to-xml" && s.startsWith("<"));
    if (toJson) {
      const { nodes } = parseXml(s);
      const root = nodes.find(isEl)!;
      return JSON.stringify({ [root.open.name]: elToJson(root, o.types === true) }, null, 2);
    }
    let data: unknown;
    try {
      data = JSON.parse(s);
    } catch (e) {
      throw new ToolError(`Not valid JSON: ${(e as Error).message}`);
    }
    const entries = data && typeof data === "object" && !Array.isArray(data) ? Object.entries(data) : [];
    const out = ['<?xml version="1.0" encoding="UTF-8"?>'];
    // A single top-level key is the root element, as XML → JSON writes it.
    if (entries.length === 1 && !Array.isArray(entries[0]![1]) && !entries[0]![0].startsWith("@"))
      jsonToXml(entries[0]![0], entries[0]![1], "", out);
    else {
      const root = typeof o.root === "string" && o.root.trim() ? o.root.trim() : "root";
      jsonToXml(root, Array.isArray(data) ? { item: data } : data, "", out);
    }
    return out.join("\n");
  },
  examples: [
    {
      name: "XML to JSON",
      input: '<shop id="7"><item>Pen</item><item>Ink</item><owner name="Ana"/><note>a &amp; b</note></shop>',
      expect: JSON.stringify(
        { shop: { "@id": "7", item: ["Pen", "Ink"], owner: { "@name": "Ana" }, note: "a & b" } },
        null,
        2,
      ),
    },
    {
      name: "edge: JSON to XML with attributes and a list",
      input: '{"shop":{"@id":7,"item":["Pen","Ink"],"note":"a < b","gone":null}}',
      expect:
        '<?xml version="1.0" encoding="UTF-8"?>\n<shop id="7">\n  <item>Pen</item>\n  <item>Ink</item>\n  <note>a &lt; b</note>\n  <gone/>\n</shop>',
    },
    {
      name: "edge: numbers read as numbers",
      input: "<p><x>1.5</x><ok>true</ok></p>",
      opts: { types: true },
      expect: JSON.stringify({ p: { x: 1.5, ok: true } }, null, 2),
    },
    { name: "invalid: broken XML", input: "<a><b></a>", error: "doesn't match" },
  ],
};
export default def;
