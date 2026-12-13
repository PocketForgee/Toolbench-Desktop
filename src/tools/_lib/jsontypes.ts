// JSON sample → type model → code in eight languages. Objects in one array merge into one type; a key
// missing from some of them becomes optional, a null makes the field nullable, int + float gives float.
import { ToolError, type Category, type Example, type ToolDef } from "../../core/types";

export type T =
  | { k: "null" }
  // "never": an empty array's element, which merges into whatever else is seen.
  | { k: "bool" | "int" | "float" | "string" | "any" | "never"; nullable?: boolean }
  | { k: "array"; of: T; nullable?: boolean }
  | { k: "object"; fields: Map<string, Field>; nullable?: boolean; name?: string };
export type Field = { type: T; optional: boolean };
type Obj = Extract<T, { k: "object" }>;

const MAX_DEPTH = 100;

function infer(v: unknown, depth = 0): T {
  if (depth > MAX_DEPTH) throw new ToolError(`This JSON nests deeper than ${MAX_DEPTH} levels.`);
  if (v === null) return { k: "null" };
  if (typeof v === "boolean") return { k: "bool" };
  if (typeof v === "number") return { k: Number.isInteger(v) ? "int" : "float" };
  if (typeof v === "string") return { k: "string" };
  // An empty array says nothing about its elements.
  if (Array.isArray(v))
    return { k: "array", of: v.length ? v.map((x) => infer(x, depth + 1)).reduce(merge) : { k: "never" } };
  const fields = new Map<string, Field>();
  for (const [key, x] of Object.entries(v as object)) fields.set(key, { type: infer(x, depth + 1), optional: false });
  return { k: "object", fields };
}

function merge(a: T, b: T): T {
  if (a.k === "never") return b;
  if (b.k === "never") return a;
  if (a.k === "null") return b.k === "null" ? b : { ...b, nullable: true };
  if (b.k === "null") return { ...a, nullable: true };
  const nullable = !!(a.nullable || b.nullable) || undefined;
  if (a.k === b.k) {
    if (a.k === "array" && b.k === "array") return { k: "array", of: merge(a.of, b.of), nullable };
    if (a.k === "object" && b.k === "object") {
      const fields = new Map<string, Field>();
      for (const [key, f] of a.fields) {
        const g = b.fields.get(key);
        fields.set(
          key,
          g ? { type: merge(f.type, g.type), optional: f.optional || g.optional } : { ...f, optional: true },
        );
      }
      for (const [key, g] of b.fields) if (!a.fields.has(key)) fields.set(key, { ...g, optional: true });
      return { k: "object", fields, nullable };
    }
    return { ...a, nullable } as T;
  }
  if ((a.k === "int" && b.k === "float") || (a.k === "float" && b.k === "int")) return { k: "float", nullable };
  return { k: "any", nullable };
}
// ---------- names ----------
export const words = (key: string) =>
  key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
export const pascal = (key: string) => fixStart(words(key).map(cap).join("") || "Field");
export const camel = (key: string) => {
  const p = pascal(key);
  return /^_/.test(p) ? p : p.charAt(0).toLowerCase() + p.slice(1);
};
export const snake = (key: string) =>
  fixStart(
    words(key)
      .map((w) => w.toLowerCase())
      .join("_") || "field",
  );
const fixStart = (s: string) => (/^[0-9]/.test(s) ? "_" + s : s);
const singular = (s: string) =>
  /ies$/i.test(s) ? s.slice(0, -3) + "y" : /(ss|us|is)$/i.test(s) ? s : /s$/i.test(s) ? s.slice(0, -1) : s;

export interface Model {
  root: T;
  /** Named object types, each after the types it uses. */
  types: Obj[];
  rootName: string;
}

/** Parses a JSON sample and names every object type. */
export function model(text: string, rootName: string): Model {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new ToolError(`Not valid JSON: ${(e as Error).message}`);
  }
  const root = infer(data);
  const top = root.k === "array" ? root.of : root;
  if (top.k !== "object") throw new ToolError("Give a JSON object, or an array of objects, to describe as a type.");
  const used = new Set<string>();
  const types: Obj[] = [];
  const name = (t: Obj, want: string) => {
    let n = pascal(want) || "Item";
    for (let i = 2; used.has(n); i++) n = pascal(want) + i;
    used.add(n);
    t.name = n;
  };
  const rn = pascal(rootName || "Root");
  const walk = (t: T, want: string) => {
    if (t.k === "array") return walk(t.of, singular(want));
    if (t.k !== "object") return;
    name(t, want);
    for (const [key, f] of t.fields) walk(f.type, key);
    types.push(t);
  };
  // The root is named first so it keeps its name; children are listed before it.
  if (top.k === "object") {
    used.add(rn);
    top.name = rn;
    for (const [key, f] of top.fields) walk(f.type, key);
    types.push(top);
  }
  return { root, types, rootName: rn };
}

// ---------- emitters ----------
export type Lang = "go" | "pydantic" | "rust" | "kotlin" | "java" | "csharp" | "swift" | "zod" | "typescript";

const RESERVED: Record<Lang, Set<string>> = {
  go: new Set(),
  pydantic: new Set(
    "and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield None True False".split(
      " ",
    ),
  ),
  rust: new Set(
    "as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self static struct super trait true type unsafe use where while".split(
      " ",
    ),
  ),
  kotlin: new Set(
    "as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while".split(
      " ",
    ),
  ),
  java: new Set(
    "abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static super switch synchronized this throw throws transient try void volatile while true false null record".split(
      " ",
    ),
  ),
  csharp: new Set(),
  swift: new Set(
    "associatedtype class deinit enum extension func import init inout internal let operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as false is nil self super throw throws true try".split(
      " ",
    ),
  ),
  zod: new Set(),
  typescript: new Set(),
};

const q = JSON.stringify;
/** Field identifiers for one type, numbered when two keys map to the same name (user_name, userName). */
function names(o: Obj, f: (key: string) => string) {
  const seen = new Set<string>();
  const out = new Map<string, string>();
  for (const key of o.fields.keys()) {
    let n = f(key);
    for (let i = 2; seen.has(n); i++) n = f(key) + i;
    seen.add(n);
    out.set(key, n);
  }
  return out;
}
const isNullable = (t: T) => t.k === "null" || !!t.nullable;

export function emit(m: Model, lang: Lang): string {
  return EMIT[lang](m);
}

const EMIT: Record<Lang, (m: Model) => string> = {
  go(m) {
    // Go style writes initialisms in capitals: UserID, not UserId.
    const INIT = new Set([
      "id",
      "url",
      "uri",
      "http",
      "https",
      "api",
      "json",
      "xml",
      "uuid",
      "ip",
      "html",
      "sql",
      "css",
      "cpu",
      "tls",
      "ttl",
    ]);
    const goName = (key: string) =>
      fixStart(
        words(key)
          .map((w) => (INIT.has(w.toLowerCase()) ? w.toUpperCase() : cap(w)))
          .join("") || "Field",
      );
    const ty = (t: T): string => {
      const base =
        t.k === "object"
          ? t.name!
          : t.k === "array"
            ? `[]${ty(t.of)}`
            : t.k === "string"
              ? "string"
              : t.k === "int"
                ? "int64"
                : t.k === "float"
                  ? "float64"
                  : t.k === "bool"
                    ? "bool"
                    : "any";
      return isNullable(t) && t.k !== "array" && t.k !== "any" && t.k !== "null" ? `*${base}` : base;
    };
    const out = m.types.map((o) => {
      const nm = names(o, goName);
      const rows = [...o.fields].map(
        ([key, f]) => `\t${nm.get(key)} ${ty(f.type)} \`json:"${key}${f.optional ? ",omitempty" : ""}"\``,
      );
      return `type ${o.name} struct {\n${rows.join("\n")}\n}`;
    });
    if (m.root.k === "array") out.push(`type ${m.rootName}List ${ty(m.root)}`);
    return out.join("\n\n");
  },

  pydantic(m) {
    let any = false,
      opt = false,
      alias = false;
    const ty = (t: T): string => {
      if (t.k === "any" || t.k === "null" || t.k === "never") any = true;
      return t.k === "object"
        ? t.name!
        : t.k === "array"
          ? `list[${ty(t.of)}]`
          : t.k === "string"
            ? "str"
            : t.k === "int"
              ? "int"
              : t.k === "float"
                ? "float"
                : t.k === "bool"
                  ? "bool"
                  : "Any";
    };
    const body = m.types.map((o) => {
      const nm = names(o, snake);
      const rows = [...o.fields].map(([key, f]) => {
        let name = nm.get(key)!;
        if (RESERVED.pydantic.has(name)) name += "_";
        let t = ty(f.type);
        const maybe = f.optional || isNullable(f.type);
        if (maybe && t !== "Any") {
          t = `Optional[${t}]`;
          opt = true;
        }
        const extra: string[] = [];
        if (name !== key) {
          alias = true;
          extra.push(`alias=${q(key)}`);
        }
        const dflt = maybe
          ? extra.length
            ? `Field(None, ${extra.join(", ")})`
            : "None"
          : extra.length
            ? `Field(${extra.join(", ")})`
            : "";
        return `    ${name}: ${t}${dflt ? ` = ${dflt}` : ""}`;
      });
      return `class ${o.name}(BaseModel):\n${rows.length ? rows.join("\n") : "    pass"}`;
    });
    if (m.root.k === "array") body.push(`${m.rootName}List = list[${m.rootName}]`);
    const typing = [any && "Any", opt && "Optional"].filter(Boolean);
    const head = [
      "from __future__ import annotations",
      "",
      ...(typing.length ? [`from typing import ${typing.join(", ")}`, ""] : []),
      `from pydantic import BaseModel${alias ? ", Field" : ""}`,
    ];
    return [...head, "", "", body.join("\n\n\n")].join("\n");
  },

  rust(m) {
    let value = false;
    const ty = (t: T): string => {
      const base =
        t.k === "object"
          ? t.name!
          : t.k === "array"
            ? `Vec<${ty(t.of)}>`
            : t.k === "string"
              ? "String"
              : t.k === "int"
                ? "i64"
                : t.k === "float"
                  ? "f64"
                  : t.k === "bool"
                    ? "bool"
                    : ((value = true), "Value");
      return isNullable(t) && base !== "Value" ? `Option<${base}>` : base;
    };
    const body = m.types.map((o) => {
      const nm = names(o, snake);
      const rows = [...o.fields].map(([key, f]) => {
        let name = nm.get(key)!;
        let t = ty(f.type);
        if (f.optional && !t.startsWith("Option<") && t !== "Value") t = `Option<${t}>`;
        const attrs: string[] = [];
        if (RESERVED.rust.has(name)) name = `r#${name}`;
        if (name.replace(/^r#/, "") !== key) attrs.push(`rename = ${q(key)}`);
        if (f.optional) attrs.push("default", `skip_serializing_if = "Option::is_none"`);
        return `${attrs.length ? `    #[serde(${attrs.join(", ")})]\n` : ""}    pub ${name}: ${t},`;
      });
      return `#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct ${o.name} {\n${rows.join("\n")}\n}`;
    });
    if (m.root.k === "array") body.push(`pub type ${m.rootName}List = ${ty(m.root)};`);
    return [`use serde::{Deserialize, Serialize};${value ? "\nuse serde_json::Value;" : ""}`, ...body].join("\n\n");
  },

  kotlin(m) {
    let el = false;
    const ty = (t: T): string => {
      const base =
        t.k === "object"
          ? t.name!
          : t.k === "array"
            ? `List<${ty(t.of)}>`
            : t.k === "string"
              ? "String"
              : t.k === "int"
                ? "Long"
                : t.k === "float"
                  ? "Double"
                  : t.k === "bool"
                    ? "Boolean"
                    : ((el = true), "JsonElement");
      return isNullable(t) ? `${base}?` : base;
    };
    const body = m.types.map((o) => {
      const nm = names(o, camel);
      const rows = [...o.fields].map(([key, f]) => {
        let name = nm.get(key)!;
        if (RESERVED.kotlin.has(name)) name = `\`${name}\``;
        let t = ty(f.type);
        if (f.optional && !t.endsWith("?")) t += "?";
        const ann = name.replace(/`/g, "") !== key ? `@SerialName(${q(key)}) ` : "";
        return `    ${ann}val ${name}: ${t}${t.endsWith("?") ? " = null" : ""},`;
      });
      return `@Serializable\ndata class ${o.name}(\n${rows.join("\n")}\n)`;
    });
    if (m.root.k === "array") body.push(`typealias ${m.rootName}List = ${ty(m.root)}`);
    const imports = [
      "kotlinx.serialization.SerialName",
      "kotlinx.serialization.Serializable",
      ...(el ? ["kotlinx.serialization.json.JsonElement"] : []),
    ];
    return [imports.map((i) => `import ${i}`).join("\n"), ...body].join("\n\n");
  },

  java(m) {
    let list = false,
      prop = false;
    const ty = (t: T): string =>
      t.k === "object"
        ? t.name!
        : t.k === "array"
          ? ((list = true), `List<${ty(t.of)}>`)
          : t.k === "string"
            ? "String"
            : t.k === "int"
              ? "Long"
              : t.k === "float"
                ? "Double"
                : t.k === "bool"
                  ? "Boolean"
                  : "Object";
    const cls = (o: Obj, nested: boolean) => {
      const nm = names(o, camel);
      const fields = [...o.fields].map(([key, f]) => {
        let name = nm.get(key)!;
        if (RESERVED.java.has(name)) name += "_";
        return { key, name, t: ty(f.type) };
      });
      const rows = fields.flatMap(({ key, name, t }) => {
        const ann = name !== key ? ((prop = true), `    @JsonProperty(${q(key)})\n`) : "";
        return [`${ann}    private ${t} ${name};`];
      });
      const acc = fields.flatMap(({ name, t }) => {
        const P = name.charAt(0).toUpperCase() + name.slice(1);
        return [
          `    public ${t} get${P}() { return ${name}; }`,
          `    public void set${P}(${t} ${name}) { this.${name} = ${name}; }`,
        ];
      });
      const inner = [rows.join("\n"), acc.join("\n")].filter(Boolean).join("\n\n");
      return `public ${nested ? "static " : ""}class ${o.name} {\n${inner}\n}`;
    };
    const root = m.types.at(-1)!;
    const kids = m.types.slice(0, -1).map((o) => cls(o, true).replace(/^(?=.)/gm, "    "));
    const rootSrc = cls(root, false).replace(/\n}$/, kids.length ? `\n\n${kids.join("\n\n")}\n}` : "\n}");
    const imports = [
      list && "import java.util.List;",
      prop && "import com.fasterxml.jackson.annotation.JsonProperty;",
    ].filter(Boolean);
    const note = m.root.k === "array" ? `// The JSON is a list: read it as List<${m.rootName}>.\n` : "";
    return `${imports.length ? imports.join("\n") + "\n\n" : ""}${note}${rootSrc}`;
  },

  csharp(m) {
    let list = false;
    const ty = (t: T): string => {
      const base =
        t.k === "object"
          ? t.name!
          : t.k === "array"
            ? ((list = true), `List<${ty(t.of)}>`)
            : t.k === "string"
              ? "string"
              : t.k === "int"
                ? "long"
                : t.k === "float"
                  ? "double"
                  : t.k === "bool"
                    ? "bool"
                    : "JsonElement";
      return isNullable(t) ? `${base}?` : base;
    };
    const body = m.types.map((o) => {
      const nm = names(o, pascal);
      const rows = [...o.fields].map(([key, f]) => {
        let name = nm.get(key)!;
        if (name === o.name) name += "Value";
        let t = ty(f.type);
        if (f.optional && !t.endsWith("?")) t += "?";
        return `    [JsonPropertyName(${q(key)})]\n    public ${t} ${name} { get; set; }`;
      });
      return `public class ${o.name}\n{\n${rows.join("\n\n")}\n}`;
    });
    const using = [
      list && "using System.Collections.Generic;",
      "using System.Text.Json;",
      "using System.Text.Json.Serialization;",
    ].filter(Boolean);
    const note = m.root.k === "array" ? `// The JSON is a list: read it as List<${m.rootName}>.\n` : "";
    return `${using.join("\n")}\n\n${note}${body.join("\n\n")}`;
  },

  swift(m) {
    let anyValue = false;
    const ty = (t: T): string => {
      const base =
        t.k === "object"
          ? t.name!
          : t.k === "array"
            ? `[${ty(t.of)}]`
            : t.k === "string"
              ? "String"
              : t.k === "int"
                ? "Int"
                : t.k === "float"
                  ? "Double"
                  : t.k === "bool"
                    ? "Bool"
                    : ((anyValue = true), "JSONValue");
      return isNullable(t) ? `${base}?` : base;
    };
    const body = m.types.map((o) => {
      const nm = names(o, camel);
      const fields = [...o.fields].map(([key, f]) => {
        let name = nm.get(key)!;
        if (RESERVED.swift.has(name)) name = `\`${name}\``;
        let t = ty(f.type);
        if (f.optional && !t.endsWith("?")) t += "?";
        return { key, name, t };
      });
      const rows = fields.map(({ name, t }) => `    let ${name}: ${t}`);
      const renamed = fields.some(({ key, name }) => name.replace(/`/g, "") !== key);
      const keys = renamed
        ? [
            `\n    enum CodingKeys: String, CodingKey {`,
            ...fields.map(
              ({ key, name }) => `        case ${name}${name.replace(/`/g, "") !== key ? ` = ${q(key)}` : ""}`,
            ),
            "    }",
          ]
        : [];
      return `struct ${o.name}: Codable {\n${[...rows, ...keys].join("\n")}\n}`;
    });
    if (m.root.k === "array") body.push(`typealias ${m.rootName}List = ${ty(m.root)}`);
    if (anyValue)
      body.push(
        [
          "/// Any JSON value, for fields whose type varies.",
          "enum JSONValue: Codable {",
          "    case string(String), number(Double), bool(Bool), array([JSONValue]), object([String: JSONValue]), null",
          "",
          "    init(from decoder: Decoder) throws {",
          "        let c = try decoder.singleValueContainer()",
          "        if c.decodeNil() { self = .null }",
          "        else if let v = try? c.decode(Bool.self) { self = .bool(v) }",
          "        else if let v = try? c.decode(Double.self) { self = .number(v) }",
          "        else if let v = try? c.decode(String.self) { self = .string(v) }",
          "        else if let v = try? c.decode([JSONValue].self) { self = .array(v) }",
          "        else { self = .object(try c.decode([String: JSONValue].self)) }",
          "    }",
          "",
          "    func encode(to encoder: Encoder) throws {",
          "        var c = encoder.singleValueContainer()",
          "        switch self {",
          "        case .string(let v): try c.encode(v)",
          "        case .number(let v): try c.encode(v)",
          "        case .bool(let v): try c.encode(v)",
          "        case .array(let v): try c.encode(v)",
          "        case .object(let v): try c.encode(v)",
          "        case .null: try c.encodeNil()",
          "        }",
          "    }",
          "}",
        ].join("\n"),
      );
    return `import Foundation\n\n${body.join("\n\n")}`;
  },

  zod(m) {
    const ty = (t: T): string => {
      const base =
        t.k === "object"
          ? `${t.name}Schema`
          : t.k === "array"
            ? `z.array(${ty(t.of)})`
            : t.k === "string"
              ? "z.string()"
              : t.k === "int"
                ? "z.number().int()"
                : t.k === "float"
                  ? "z.number()"
                  : t.k === "bool"
                    ? "z.boolean()"
                    : t.k === "null"
                      ? "z.null()"
                      : "z.unknown()";
      return isNullable(t) && t.k !== "null" && t.k !== "any" ? `${base}.nullable()` : base;
    };
    const ident = /^[A-Za-z_$][\w$]*$/;
    const body = m.types.map((o) => {
      const rows = [...o.fields].map(
        ([key, f]) => `  ${ident.test(key) ? key : q(key)}: ${ty(f.type)}${f.optional ? ".optional()" : ""},`,
      );
      return `export const ${o.name}Schema = z.object({\n${rows.join("\n")}\n});\nexport type ${o.name} = z.infer<typeof ${o.name}Schema>;`;
    });
    if (m.root.k === "array")
      body.push(
        `export const ${m.rootName}ListSchema = ${ty(m.root)};\nexport type ${m.rootName}List = z.infer<typeof ${m.rootName}ListSchema>;`,
      );
    return `import { z } from "zod";\n\n${body.join("\n\n")}`;
  },
  typescript(m) {
    const list = (s: string) => (/[| ]/.test(s) ? `(${s})[]` : `${s}[]`);
    const ty = (t: T): string => {
      const base =
        t.k === "object"
          ? t.name!
          : t.k === "array"
            ? list(ty(t.of))
            : t.k === "string"
              ? "string"
              : t.k === "int" || t.k === "float"
                ? "number"
                : t.k === "bool"
                  ? "boolean"
                  : t.k === "null"
                    ? "null"
                    : "unknown";
      return isNullable(t) && t.k !== "null" && t.k !== "any" ? `${base} | null` : base;
    };
    const ident = /^[A-Za-z_$][\w$]*$/;
    const body = m.types.map((o) => {
      const rows = [...o.fields].map(
        ([key, f]) => `  ${ident.test(key) ? key : q(key)}${f.optional ? "?" : ""}: ${ty(f.type)};`,
      );
      return `export interface ${o.name} {\n${rows.join("\n")}\n}`;
    });
    if (m.root.k === "array") body.push(`export type ${m.rootName}List = ${ty(m.root)};`);
    return body.join("\n\n");
  },
};

// ---------- tool factory ----------

type CodeOpt = { root: string };
export const SAMPLE = JSON.stringify({
  id: 1,
  user_name: "Ana",
  score: 9.5,
  tags: ["a"],
  address: { city: "Pune", zip: null },
  orders: [{ sku: "x", qty: 2 }, { sku: "y" }],
});

export function codeTool(t: {
  id: string;
  name: string;
  lang: Lang;
  keywords: string[];
  about: string;
  /** Lines the sample's output must contain. */
  sample: string[];
  category?: Category;
}): ToolDef<string, string, CodeOpt> {
  const examples: Example<string, string, CodeOpt>[] = [
    { name: "nested sample", input: SAMPLE, expect: (o) => t.sample.every((line) => o.includes(line)) },
    {
      name: "edge: a list of objects, renamed root",
      input: '[{"a":1},{"a":2.5,"b":true}]',
      opts: { root: "Point" },
      expect: (o) => o.includes("Point") && /PointList|List<Point>/.test(o),
    },
    { name: "invalid: not JSON", input: "{nope}", error: "Not valid JSON" },
    { name: "invalid: a bare number", input: "42", error: "JSON object" },
  ];
  return {
    id: t.id,
    name: t.name,
    category: t.category ?? "Developer",
    template: "converter",
    keywords: t.keywords,
    io: { in: "json", out: "text" },
    platforms: ["windows", "android"],
    about: t.about,
    options: {
      defaults: { root: "Root" },
      fields: [{ key: "root", label: "Type name", type: "text", placeholder: "Root" }],
    },
    async run(text, o) {
      if (!text.trim()) return "";
      return emit(model(text, typeof o.root === "string" ? o.root : "Root"), t.lang);
    },
    examples,
  };
}
