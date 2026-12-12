import { ToolError, type ToolDef } from "../../core/types";

type Opt = { schema: string; all: boolean };
type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Schema = boolean | { [k: string]: unknown };
type Err = { path: string; msg: string };

const typeOf = (v: Json): string =>
  v === null
    ? "null"
    : Array.isArray(v)
      ? "array"
      : typeof v === "number"
        ? Number.isInteger(v)
          ? "integer"
          : "number"
        : typeof v;

function equal(a: Json, b: Json): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === (b as Json[]).length && a.every((x, i) => equal(x, (b as Json[])[i]!));
  const ka = Object.keys(a),
    kb = Object.keys(b);
  return (
    ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && equal(a[k]!, (b as Record<string, Json>)[k]!))
  );
}

const FORMATS: Record<string, (s: string) => boolean> = {
  date: (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T00:00:00Z")),
  "date-time": (s) =>
    /^\d{4}-\d{2}-\d{2}[Tt ]\d{2}:\d{2}:\d{2}(\.\d+)?([Zz]|[+-]\d{2}:\d{2})$/.test(s) && !isNaN(Date.parse(s)),
  time: (s) => /^\d{2}:\d{2}:\d{2}(\.\d+)?([Zz]|[+-]\d{2}:\d{2})?$/.test(s),
  email: (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s),
  uri: (s) => /^[a-z][a-z\d+.-]*:[^\s]*$/i.test(s),
  uuid: (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s),
  ipv4: (s) => /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/.test(s),
  ipv6: (s) => s.includes(":") && /^[0-9a-f:.]+$/i.test(s) && (s.match(/::/g) ?? []).length <= 1,
  hostname: (s) => s.length <= 253 && /^(?!-)[a-z\d-]{1,63}(?<!-)(\.(?!-)[a-z\d-]{1,63}(?<!-))*$/i.test(s),
};

const len = (s: string) => [...s].length;
function rx(p: string) {
  try {
    return new RegExp(p, "u");
  } catch {
    throw new ToolError(`The pattern ${p} isn't a valid regular expression.`);
  }
}
const ptr = (path: string, k: string | number) => `${path}/${String(k).replace(/~/g, "~0").replace(/\//g, "~1")}`;

/** JSON Schema draft 2020-12 and draft-07 core keywords. $ref resolves inside the same document only. */
export function validate(data: Json, schema: Schema, all = true): Err[] {
  const errs: Err[] = [];
  const root = schema;
  let depth = 0;
  const resolve = (ref: string): Schema => {
    if (!ref.startsWith("#")) throw new ToolError(`Only references inside this schema are supported, not ${ref}.`);
    let cur: unknown = root;
    for (const raw of ref.slice(1).split("/").slice(1)) {
      const k = decodeURIComponent(raw).replace(/~1/g, "/").replace(/~0/g, "~");
      if (!cur || typeof cur !== "object" || !Object.hasOwn(cur, k))
        throw new ToolError(`$ref ${ref} points to nothing in the schema.`);
      cur = (cur as Record<string, unknown>)[k];
    }
    return cur as Schema;
  };
  const check = (v: Json, s: Schema, path: string, out: Err[]): void => {
    if (s === true) return;
    if (s === false) return void out.push({ path, msg: "nothing is allowed here (schema is false)" });
    if (typeof s !== "object" || s === null || Array.isArray(s))
      throw new ToolError(`The schema at ${path || "/"} must be an object or true/false.`);
    if (++depth > 200) throw new ToolError("The schema refers to itself without end ($ref loop).");
    try {
      const add = (msg: string, at = path) => void out.push({ path: at, msg });
      if (typeof s.$ref === "string") check(v, resolve(s.$ref), path, out);
      const t = typeOf(v);
      if (s.type !== undefined) {
        const types = (Array.isArray(s.type) ? s.type : [s.type]) as string[];
        if (!types.some((x) => x === t || (x === "number" && t === "integer")))
          return add(`should be ${types.join(" or ")}, not ${t}`);
      }
      if (Array.isArray(s.enum) && !s.enum.some((e) => equal(v, e as Json)))
        add(`should be one of ${s.enum.map((e) => JSON.stringify(e)).join(", ")}`);
      if ("const" in s && !equal(v, s.const as Json)) add(`should be ${JSON.stringify(s.const)}`);
      if (typeof v === "number") {
        if (typeof s.minimum === "number" && v < s.minimum) add(`should be at least ${s.minimum}`);
        if (typeof s.maximum === "number" && v > s.maximum) add(`should be at most ${s.maximum}`);
        if (typeof s.exclusiveMinimum === "number" && v <= s.exclusiveMinimum)
          add(`should be more than ${s.exclusiveMinimum}`);
        if (typeof s.exclusiveMaximum === "number" && v >= s.exclusiveMaximum)
          add(`should be less than ${s.exclusiveMaximum}`);
        if (
          typeof s.multipleOf === "number" &&
          s.multipleOf > 0 &&
          Math.abs(v / s.multipleOf - Math.round(v / s.multipleOf)) > 1e-9
        )
          add(`should be a multiple of ${s.multipleOf}`);
      }
      if (typeof v === "string") {
        const chars = (n: number) => `${n} character${n === 1 ? "" : "s"}`;
        if (typeof s.minLength === "number" && len(v) < s.minLength) add(`should be at least ${chars(s.minLength)}`);
        if (typeof s.maxLength === "number" && len(v) > s.maxLength) add(`should be at most ${chars(s.maxLength)}`);
        if (typeof s.pattern === "string" && !rx(s.pattern).test(v)) add(`should match the pattern ${s.pattern}`);
        if (typeof s.format === "string" && Object.hasOwn(FORMATS, s.format) && !FORMATS[s.format]!(v))
          add(`isn't a valid ${s.format}`);
      }
      if (Array.isArray(v)) {
        if (typeof s.minItems === "number" && v.length < s.minItems) add(`should have at least ${s.minItems} items`);
        if (typeof s.maxItems === "number" && v.length > s.maxItems) add(`should have at most ${s.maxItems} items`);
        if (s.uniqueItems === true)
          for (let i = 0; i < v.length; i++)
            for (let j = 0; j < i; j++)
              if (equal(v[i]!, v[j]!)) add(`items ${j} and ${i} are the same; items should be unique`);
        const prefix = (
          Array.isArray(s.prefixItems) ? s.prefixItems : Array.isArray(s.items) ? s.items : []
        ) as Schema[];
        prefix.forEach((ps, i) => i < v.length && check(v[i]!, ps, ptr(path, i), out));
        const rest = Array.isArray(s.items) ? s.additionalItems : s.items;
        if (rest !== undefined)
          for (let i = prefix.length; i < v.length; i++) check(v[i]!, rest as Schema, ptr(path, i), out);
        if (s.contains !== undefined) {
          const n = v.filter((x) => {
            const e: Err[] = [];
            check(x, s.contains as Schema, path, e);
            return !e.length;
          }).length;
          const min = typeof s.minContains === "number" ? s.minContains : 1;
          if (n < min) add(`should contain at least ${min} matching item${min === 1 ? "" : "s"}`);
          if (typeof s.maxContains === "number" && n > s.maxContains)
            add(`should contain at most ${s.maxContains} matching items`);
        }
      }
      if (t === "object") {
        const o = v as Record<string, Json>;
        const keys = Object.keys(o);
        if (Array.isArray(s.required))
          for (const k of s.required as string[])
            if (!Object.hasOwn(o, k)) add(`is missing the required property "${k}"`);
        if (typeof s.minProperties === "number" && keys.length < s.minProperties)
          add(`should have at least ${s.minProperties} properties`);
        if (typeof s.maxProperties === "number" && keys.length > s.maxProperties)
          add(`should have at most ${s.maxProperties} properties`);
        const props = (s.properties ?? {}) as Record<string, Schema>;
        const pats = Object.entries((s.patternProperties ?? {}) as Record<string, Schema>).map(
          ([p, sc]) => [rx(p), sc] as const,
        );
        for (const k of keys) {
          let known = false;
          if (Object.hasOwn(props, k)) {
            known = true;
            check(o[k]!, props[k]!, ptr(path, k), out);
          }
          for (const [re, sc] of pats)
            if (re.test(k)) {
              known = true;
              check(o[k]!, sc, ptr(path, k), out);
            }
          if (!known && s.additionalProperties !== undefined) {
            if (s.additionalProperties === false) add(`has "${k}", which isn't allowed`, ptr(path, k));
            else check(o[k]!, s.additionalProperties as Schema, ptr(path, k), out);
          }
          if (s.propertyNames !== undefined) check(k, s.propertyNames as Schema, ptr(path, k), out);
        }
        const dr = (s.dependentRequired ?? {}) as Record<string, string[]>;
        for (const [k, need] of Object.entries(dr))
          if (Object.hasOwn(o, k))
            for (const n of need) if (!Object.hasOwn(o, n)) add(`has "${k}", so it also needs "${n}"`);
      }
      if (Array.isArray(s.allOf)) for (const sub of s.allOf as Schema[]) check(v, sub, path, out);
      const passes = (sub: Schema) => {
        const e: Err[] = [];
        check(v, sub, path, e);
        return !e.length;
      };
      if (Array.isArray(s.anyOf) && !(s.anyOf as Schema[]).some(passes)) add("doesn't match any of the anyOf choices");
      if (Array.isArray(s.oneOf)) {
        const n = (s.oneOf as Schema[]).filter(passes).length;
        if (n !== 1)
          add(
            n
              ? `matches ${n} of the oneOf choices; it should match exactly one`
              : "doesn't match any of the oneOf choices",
          );
      }
      if (s.not !== undefined && passes(s.not as Schema)) add("matches the schema under not, so it's rejected");
      if (s.if !== undefined) {
        if (passes(s.if as Schema)) {
          if (s.then !== undefined) check(v, s.then as Schema, path, out);
        } else if (s.else !== undefined) check(v, s.else as Schema, path, out);
      }
    } finally {
      depth--;
    }
  };
  check(data, schema, "", errs);
  return all ? errs : errs.slice(0, 1);
}

function parse(text: string, what: string): Json {
  try {
    return JSON.parse(text) as Json;
  } catch (e) {
    throw new ToolError(`The ${what} isn't valid JSON: ${(e as Error).message}`);
  }
}

const def: ToolDef<string, string, Opt> = {
  id: "json-schema-validator",
  name: "JSON Schema Validator",
  category: "Developer",
  template: "text",
  keywords: [
    "json schema",
    "validate json",
    "schema validation",
    "json validator",
    "draft 2020-12",
    "api payload check",
  ],
  io: { in: "json", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Checks JSON against a JSON Schema (draft 2020-12 and draft-07 keywords: types, required, patterns, formats, ranges, allOf/anyOf/oneOf, if/then, $ref inside the schema) and lists every problem with its path.",
  options: {
    defaults: {
      schema:
        '{\n  "type": "object",\n  "required": ["name", "age"],\n  "properties": {\n    "name": { "type": "string", "minLength": 1 },\n    "age": { "type": "integer", "minimum": 0 },\n    "email": { "type": "string", "format": "email" }\n  },\n  "additionalProperties": false\n}',
      all: true,
    },
    fields: [
      { key: "schema", label: "Schema", type: "text", multiline: true },
      { key: "all", label: "List every problem", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const data = parse(text, "data");
    const schema = parse(typeof o.schema === "string" && o.schema.trim() ? o.schema : "true", "schema") as Schema;
    const errs = validate(data, schema, o.all !== false);
    if (!errs.length) return "Valid: the data matches the schema.";
    return `${errs.length} problem${errs.length === 1 ? "" : "s"}:\n${errs.map((e) => `${e.path || "/"}  ${e.msg}`).join("\n")}`;
  },
  examples: [
    {
      name: "valid data",
      input: '{"name":"Asha","age":31,"email":"asha@example.com"}',
      expect: "Valid: the data matches the schema.",
    },
    {
      name: "edge: several problems with paths",
      input: '{"name":"","age":-1,"email":"nope","extra":1}',
      expect:
        "4 problems:\n/name  should be at least 1 character\n/age  should be at least 0\n/email  isn't a valid email\n/extra  has \"extra\", which isn't allowed",
    },
    {
      name: "edge: $ref and oneOf",
      input: '{"pets":[{"kind":"cat"},{"kind":"dog","barks":true},{"kind":"fish"}]}',
      opts: {
        schema:
          '{"$defs":{"pet":{"oneOf":[{"properties":{"kind":{"const":"cat"}}},{"properties":{"kind":{"const":"dog"}},"required":["barks"]}]}},"properties":{"pets":{"type":"array","items":{"$ref":"#/$defs/pet"}}}}',
      },
      expect: "1 problem:\n/pets/2  doesn't match any of the oneOf choices",
    },
    { name: "invalid: data isn't JSON", input: "{name:1}", error: "data isn't valid JSON" },
  ],
};
export default def;
