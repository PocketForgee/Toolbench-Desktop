import type { ToolDef } from "../../core/types";
import { type Json, unflatten } from "../_lib/jsonx";
import { asNum, readTable } from "../_lib/table";

type Opt = { shape: "objects" | "arrays" | "columns"; types: boolean; nested: boolean };

const value = (v: string, types: boolean): Json => {
  if (!types) return v;
  const t = v.trim();
  if (t === "") return null;
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === "true";
  // Leading zeros (zip codes, phone numbers) stay text.
  if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(t)) return asNum(t);
  return v;
};

const def: ToolDef<string, string, Opt> = {
  id: "csv-to-json",
  name: "CSV to JSON",
  category: "Data",
  template: "converter",
  keywords: ["csv to json", "convert csv", "spreadsheet to json", "csv json array", "table to json"],
  io: { in: "csv", out: "json" },
  platforms: ["windows", "android"],
  about:
    "Turn a CSV into JSON: a list of objects keyed by the header, a list of arrays, or one list per column. Numbers and true/false become JSON values (zip codes with leading zeros stay text), and keys like address.city can become nested objects.",
  options: {
    defaults: { shape: "objects", types: true, nested: false },
    fields: [
      {
        key: "shape",
        label: "Shape",
        type: "segmented",
        choices: [
          ["objects", "Objects"],
          ["arrays", "Arrays"],
          ["columns", "Columns"],
        ],
      },
      { key: "types", label: "Numbers, true/false and empty as JSON values", type: "toggle" },
      { key: "nested", label: "Dotted names make nested objects", type: "toggle", when: (o) => o.shape === "objects" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { head, rows } = readTable(text);
    const t = !!o.types;
    let out: Json;
    if (o.shape === "arrays") out = [head, ...rows.map((r) => r.map((v) => value(v, t)))];
    else if (o.shape === "columns")
      out = Object.fromEntries(head.map((h, i) => [h, rows.map((r) => value(r[i] ?? "", t))]));
    else
      out = rows.map((r) => {
        const obj: { [k: string]: Json } = Object.create(null);
        head.forEach((h, i) => (obj[h] = value(r[i] ?? "", t)));
        return o.nested ? unflatten(obj) : obj;
      });
    return JSON.stringify(out, null, 2);
  },
  examples: [
    {
      name: "objects with types",
      input: "id,name,zip,ok\n1,Ana,01310,true",
      expect: '[\n  {\n    "id": 1,\n    "name": "Ana",\n    "zip": "01310",\n    "ok": true\n  }\n]',
    },
    {
      name: "edge: nested names",
      input: "name;address.city\nAna;Pune",
      opts: { nested: true },
      expect: '[\n  {\n    "name": "Ana",\n    "address": {\n      "city": "Pune"\n    }\n  }\n]',
    },
    {
      name: "edge: columns",
      input: "a,b\n1,x\n2,",
      opts: { shape: "columns" },
      expect: '{\n  "a": [\n    1,\n    2\n  ],\n  "b": [\n    "x",\n    null\n  ]\n}',
    },
  ],
};
export default def;
