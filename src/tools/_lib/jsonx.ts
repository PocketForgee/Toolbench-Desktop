// JSON helpers for the data tools: parse with a line and column, key sorting, flatten/unflatten, a schema from a
// sample, a structural diff, a text tree, and a JSONPath subset ($ . .. * [n] [a,b] [s:e:st] [?(...)]).
import { ToolError } from "../../core/types";

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

/** "line 3, column 7" for an offset in text. */
export function where(text: string, at: number): string {
  const before = text.slice(0, at);
  const line = before.split("\n").length;
  const col = at - before.lastIndexOf("\n");
  return `line ${line}, column ${col}`;
}

/** JSON.parse with the place of the first mistake in plain words. */
export function parseJson(text: string, what = "This"): Json {
  try {
    return JSON.parse(text) as Json;
  } catch (e) {
    const m = String((e as Error).message);
    const pos = /position (\d+)/.exec(m)?.[1];
    const lc = /line (\d+) column (\d+)/.exec(m);
    const place = pos ? where(text, Number(pos)) : lc ? `line ${lc[1]}, column ${lc[2]}` : "";
    const why = m
      .replace(/^JSON\.parse: /, "")
      .replace(/ in JSON at position \d+.*$/, "")
      .replace(/ at line \d+ column \d+.*$/, "");
    throw new ToolError(`${what} isn't valid JSON${place ? ` (${place})` : ""}: ${why}.`);
  }
}

export const isObj = (v: Json): v is { [k: string]: Json } => typeof v === "object" && v !== null && !Array.isArray(v);

export function sortKeys(v: Json, arrays = false): Json {
  if (Array.isArray(v)) {
    const xs = v.map((x) => sortKeys(x, arrays));
    return arrays ? xs.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))) : xs;
  }
  if (!isObj(v)) return v;
  const out: { [k: string]: Json } = {};
  for (const k of Object.keys(v).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) out[k] = sortKeys(v[k]!, arrays);
  return out;
}

const SAFE_KEY = /^[A-Za-z_$][\w$]*$/;

/** Nested JSON to one level: {"a":{"b":[1]}} → {"a.b[0]": 1} (or "a.b.0" with dots only). */
export function flatten(v: Json, sep = ".", arrays: "brackets" | "dots" = "brackets"): { [k: string]: Json } {
  const out: { [k: string]: Json } = {};
  const walk = (x: Json, path: string) => {
    if (Array.isArray(x) && x.length) {
      x.forEach((y, i) => walk(y, arrays === "brackets" ? `${path}[${i}]` : path ? `${path}${sep}${i}` : String(i)));
    } else if (isObj(x) && Object.keys(x).length) {
      for (const [k, y] of Object.entries(x)) walk(y, path ? `${path}${sep}${k}` : k);
    } else out[path] = x;
  };
  walk(v, "");
  return out;
}

/** The reverse of flatten: keys split on the separator and [n] become nested objects and arrays. */
export function unflatten(o: { [k: string]: Json }, sep = "."): Json {
  if (!isObj(o)) throw new ToolError('Give a flat JSON object, like {"a.b": 1}.');
  let root: Json = {};
  for (const [key, val] of Object.entries(o)) {
    const parts: (string | number)[] = [];
    for (const seg of key.split(sep)) {
      const m = /^([^[\]]*)((?:\[\d+\])*)$/.exec(seg);
      if (!m) {
        parts.push(seg);
        continue;
      }
      if (m[1]) parts.push(/^\d+$/.test(m[1]) ? Number(m[1]) : m[1]);
      for (const n of m[2]!.matchAll(/\[(\d+)\]/g)) parts.push(Number(n[1]));
    }
    if (!parts.length) continue;
    if (typeof parts[0] === "number" && isObj(root) && !Object.keys(root).length) root = [];
    let cur: Json = root;
    parts.forEach((p, i) => {
      const last = i === parts.length - 1;
      const nextIsIndex = typeof parts[i + 1] === "number";
      const box = cur as { [k: string]: Json } & Json[];
      const k = p as never;
      if (last) box[k] = val as never;
      else {
        if (box[k] === undefined || box[k] === null || typeof box[k] !== "object")
          box[k] = (nextIsIndex ? [] : {}) as never;
        cur = box[k] as Json;
      }
    });
  }
  return root;
}

// ---------- schema from a sample ----------

const FORMATS: [string, RegExp][] = [
  ["date-time", /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/],
  ["date", /^\d{4}-\d{2}-\d{2}$/],
  ["email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/],
  ["uri", /^https?:\/\/\S+$/],
  ["uuid", /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i],
];

type Schema = { [k: string]: Json };
const typeName = (v: Json) =>
  v === null
    ? "null"
    : Array.isArray(v)
      ? "array"
      : typeof v === "number"
        ? Number.isInteger(v)
          ? "integer"
          : "number"
        : typeof v;

/** A JSON Schema that the sample (and others like it) passes: types, required keys, formats. */
export function schemaOf(samples: Json[]): Schema {
  const types = new Set(samples.map(typeName));
  if (types.has("integer") && types.has("number")) types.delete("integer");
  const out: Schema = {};
  const list = [...types];
  out.type = list.length === 1 ? list[0]! : list;
  const strings = samples.filter((s): s is string => typeof s === "string");
  if (strings.length && strings.length === samples.filter((s) => s !== null).length) {
    const f = FORMATS.find(([, rx]) => strings.every((s) => rx.test(s)));
    if (f) out.format = f[0];
  }
  const objs = samples.filter(isObj);
  if (objs.length) {
    const keys = [...new Set(objs.flatMap((o) => Object.keys(o)))];
    const props: Schema = {};
    for (const k of keys) props[k] = schemaOf(objs.filter((o) => k in o).map((o) => o[k]!));
    out.properties = props;
    const req = keys.filter((k) => objs.every((o) => k in o));
    if (req.length) out.required = req;
  }
  const arrs = samples.filter((s): s is Json[] => Array.isArray(s));
  if (arrs.length) {
    const items = arrs.flat();
    if (items.length) out.items = schemaOf(items);
  }
  return out;
}

// ---------- diff ----------

export type Change = { op: "+" | "-" | "~"; path: string; from?: Json; to?: Json };
const step = (path: string, k: string | number) =>
  typeof k === "number" ? `${path}[${k}]` : SAFE_KEY.test(k) ? `${path}.${k}` : `${path}[${JSON.stringify(k)}]`;

/** What changed from a to b, by path. Arrays compare by position. */
export function jsonDiff(a: Json, b: Json, path = "$", out: Change[] = []): Change[] {
  if (isObj(a) && isObj(b)) {
    for (const k of Object.keys(a)) {
      if (!(k in b)) out.push({ op: "-", path: step(path, k), from: a[k] });
      else jsonDiff(a[k]!, b[k]!, step(path, k), out);
    }
    for (const k of Object.keys(b)) if (!(k in a)) out.push({ op: "+", path: step(path, k), to: b[k] });
  } else if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      if (i >= b.length) out.push({ op: "-", path: step(path, i), from: a[i] });
      else if (i >= a.length) out.push({ op: "+", path: step(path, i), to: b[i] });
      else jsonDiff(a[i]!, b[i]!, step(path, i), out);
    }
  } else if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ op: "~", path, from: a, to: b });
  return out;
}

// ---------- tree ----------

const short = (v: Json) => {
  const s = JSON.stringify(v);
  return s.length > 80 ? `${s.slice(0, 77)}…` : s;
};

/** The JSON as an outline: one line per value, with counts for objects and arrays. */
export function tree(v: Json, max = 5000): string {
  const lines: string[] = [];
  const walk = (x: Json, label: string, pre: string, last: boolean, top: boolean) => {
    if (lines.length >= max) return;
    const branch = top ? "" : last ? "└─ " : "├─ ";
    const kids: [string, Json][] = Array.isArray(x)
      ? x.map((y, i) => [`[${i}]`, y])
      : isObj(x)
        ? Object.entries(x).map(([k, y]) => [k, y])
        : [];
    const head = Array.isArray(x)
      ? `[${x.length} ${x.length === 1 ? "item" : "items"}]`
      : isObj(x)
        ? `{${kids.length} ${kids.length === 1 ? "key" : "keys"}}`
        : short(x);
    lines.push(`${pre}${branch}${label ? `${label}: ` : ""}${head}`);
    const next = top ? "" : pre + (last ? "   " : "│  ");
    kids.forEach(([k, y], i) => walk(y, k, next, i === kids.length - 1, false));
  };
  walk(v, "", "", true, true);
  if (lines.length >= max) lines.push(`… cut at ${max} lines`);
  return lines.join("\n");
}

// ---------- JSONPath ----------

type Seg =
  | { t: "key"; k: string }
  | { t: "index"; i: number[] }
  | { t: "slice"; s?: number; e?: number; st: number }
  | { t: "all" }
  | { t: "deep" }
  | { t: "keys"; k: string[] }
  | { t: "filter"; f: string };

function parsePath(p: string): Seg[] {
  const s = p.trim();
  if (!s.startsWith("$")) throw new ToolError("A JSONPath starts with $, like $.store.book[0].title.");
  const out: Seg[] = [];
  let i = 1;
  while (i < s.length) {
    if (s.startsWith("..", i)) {
      out.push({ t: "deep" });
      i += 2;
      if (s[i] === "*") {
        out.push({ t: "all" });
        i++;
      } else if (s[i] !== "[") {
        const m = /^[^.[\s]+/.exec(s.slice(i));
        if (m) {
          out.push({ t: "key", k: m[0] });
          i += m[0].length;
        }
      }
    } else if (s[i] === ".") {
      i++;
      if (s[i] === "*") {
        out.push({ t: "all" });
        i++;
      } else {
        const m = /^[^.[\s]+/.exec(s.slice(i));
        if (!m) throw new ToolError(`A name is missing after the dot at character ${i}.`);
        out.push({ t: "key", k: m[0] });
        i += m[0].length;
      }
    } else if (s[i] === "[") {
      let depth = 0;
      let j = i;
      let q: string | null = null;
      for (; j < s.length; j++) {
        const c = s[j]!;
        if (q) {
          if (c === "\\") j++;
          else if (c === q) q = null;
        } else if (c === "'" || c === '"') q = c;
        else if (c === "[") depth++;
        else if (c === "]" && --depth === 0) break;
      }
      if (j >= s.length) throw new ToolError("A [ in the path is never closed.");
      const inner = s.slice(i + 1, j).trim();
      i = j + 1;
      if (inner === "*") out.push({ t: "all" });
      else if (inner.startsWith("?"))
        out.push({
          t: "filter",
          f: inner
            .slice(1)
            .trim()
            .replace(/^\(|\)$/g, ""),
        });
      else if (/^-?\d*:-?\d*(:-?\d+)?$/.test(inner)) {
        const [a, b, c] = inner.split(":");
        out.push({ t: "slice", s: a ? Number(a) : undefined, e: b ? Number(b) : undefined, st: c ? Number(c) : 1 });
      } else if (/^-?\d+(\s*,\s*-?\d+)*$/.test(inner)) out.push({ t: "index", i: inner.split(",").map(Number) });
      else {
        const keys = [...inner.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g)].map((m) =>
          (m[1] ?? m[2])!.replace(/\\(.)/g, "$1"),
        );
        if (!keys.length) throw new ToolError(`[${inner}] isn't a key, an index, a slice or a filter.`);
        out.push({ t: "keys", k: keys });
      }
    } else throw new ToolError(`Unexpected "${s[i]}" at character ${i} of the path.`);
  }
  return out;
}

// A small, safe filter language: @.a.b, literals, == != < <= > >= =~ /re/, && || !, ( ).
type Tok = { t: "path" | "num" | "str" | "op" | "re" | "lit"; v: string };
function lex(f: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < f.length) {
    const c = f[i]!;
    if (/\s/.test(c)) i++;
    else if (c === "@" || c === "$") {
      const m = /^[@$](?:\.[A-Za-z_$][\w$]*|\[\d+\]|\['[^']*'\]|\["[^"]*"\])*/.exec(f.slice(i))!;
      out.push({ t: "path", v: m[0] });
      i += m[0].length;
    } else if (/[\d-]/.test(c) && /^-?\d/.test(f.slice(i))) {
      const m = /^-?\d+(\.\d+)?([eE][+-]?\d+)?/.exec(f.slice(i))!;
      out.push({ t: "num", v: m[0] });
      i += m[0].length;
    } else if (c === "'" || c === '"') {
      let j = i + 1;
      let v = "";
      while (j < f.length && f[j] !== c) {
        if (f[j] === "\\") j++;
        v += f[j];
        j++;
      }
      out.push({ t: "str", v });
      i = j + 1;
    } else if (c === "/") {
      const m = /^\/((?:[^/\\]|\\.)*)\/([a-z]*)/.exec(f.slice(i));
      if (!m) throw new ToolError("A regular expression in the filter is never closed.");
      out.push({ t: "re", v: `${m[1]}\u0000${m[2]}` });
      i += m[0].length;
    } else {
      const m = /^(==|!=|<=|>=|=~|&&|\|\||<|>|!|\(|\)|true\b|false\b|null\b)/.exec(f.slice(i));
      if (!m) throw new ToolError(`The filter has "${c}" where it didn't expect it.`);
      out.push({ t: /^[a-z]/.test(m[0]) ? "lit" : "op", v: m[0] });
      i += m[0].length;
    }
  }
  return out;
}

const MISSING = Symbol("missing");
function evalFilter(f: string, at: Json, root: Json): boolean {
  const toks = lex(f);
  let k = 0;
  const peek = () => toks[k];
  const value = (): Json | typeof MISSING | RegExp => {
    const t = toks[k++];
    if (!t) throw new ToolError("The filter ends too soon.");
    if (t.t === "num") return Number(t.v);
    if (t.t === "str") return t.v;
    if (t.t === "lit") return t.v === "null" ? null : t.v === "true";
    if (t.t === "re") {
      const [src, fl] = t.v.split("\u0000");
      try {
        return new RegExp(src!, fl);
      } catch {
        throw new ToolError(`/${src}/ isn't a valid regular expression.`);
      }
    }
    if (t.t === "path") {
      const got = query(t.v.startsWith("@") ? "$" + t.v.slice(1) : t.v, t.v.startsWith("@") ? at : root);
      return got.length ? got[0]!.value : MISSING;
    }
    if (t.v === "(") {
      const v = or();
      k++;
      return v;
    }
    if (t.v === "!") return !truthy(value());
    throw new ToolError(`The filter has "${t.v}" where a value should be.`);
  };
  const truthy = (v: unknown) => v !== MISSING && v !== null && v !== false;
  const cmp = (): Json | typeof MISSING | RegExp => {
    const a = value();
    const op = peek();
    if (op?.t !== "op" || !["==", "!=", "<", "<=", ">", ">=", "=~"].includes(op.v)) return a;
    k++;
    const b = value();
    if (a === MISSING || b === MISSING) return op.v === "!=";
    switch (op.v) {
      case "==":
        return JSON.stringify(a) === JSON.stringify(b);
      case "!=":
        return JSON.stringify(a) !== JSON.stringify(b);
      case "=~":
        return b instanceof RegExp && typeof a === "string" && b.test(a);
      default: {
        if (typeof a !== typeof b || (typeof a !== "number" && typeof a !== "string")) return false;
        const x = a as number;
        const y = b as number;
        return op.v === "<" ? x < y : op.v === "<=" ? x <= y : op.v === ">" ? x > y : x >= y;
      }
    }
  };
  const and = (): Json | typeof MISSING | RegExp => {
    let v = cmp();
    while (peek()?.v === "&&") {
      k++;
      const w = cmp();
      v = truthy(v) && truthy(w);
    }
    return v;
  };
  const or = (): Json | typeof MISSING | RegExp => {
    let v = and();
    while (peek()?.v === "||") {
      k++;
      const w = and();
      v = truthy(v) || truthy(w);
    }
    return v;
  };
  const v = or();
  if (k < toks.length) throw new ToolError(`The filter has something extra: "${toks[k]!.v}".`);
  return truthy(v);
}

export type Hit = { path: string; value: Json };

/** Every value the path picks, with its own path. */
export function query(path: string, root: Json): Hit[] {
  const segs = parsePath(path);
  let cur: Hit[] = [{ path: "$", value: root }];
  const kids = (h: Hit): Hit[] =>
    Array.isArray(h.value)
      ? h.value.map((v, i) => ({ path: step(h.path, i), value: v }))
      : isObj(h.value)
        ? Object.entries(h.value).map(([k, v]) => ({ path: step(h.path, k), value: v }))
        : [];
  for (let n = 0; n < segs.length; n++) {
    const s = segs[n]!;
    const next: Hit[] = [];
    if (s.t === "deep") {
      const all: Hit[] = [];
      const walk = (h: Hit) => {
        all.push(h);
        kids(h).forEach(walk);
      };
      cur.forEach(walk);
      cur = all;
      continue;
    }
    for (const h of cur) {
      const v = h.value;
      if (s.t === "key" || s.t === "keys") {
        for (const k of s.t === "key" ? [s.k] : s.k)
          if (isObj(v) && k in v) next.push({ path: step(h.path, k), value: v[k]! });
          else if (Array.isArray(v) && /^\d+$/.test(k) && Number(k) < v.length)
            next.push({ path: step(h.path, Number(k)), value: v[Number(k)]! });
      } else if (s.t === "all") next.push(...kids(h));
      else if (s.t === "index" && Array.isArray(v)) {
        for (const i0 of s.i) {
          const i = i0 < 0 ? v.length + i0 : i0;
          if (i >= 0 && i < v.length) next.push({ path: step(h.path, i), value: v[i]! });
        }
      } else if (s.t === "slice" && Array.isArray(v)) {
        const len = v.length;
        const norm = (x: number | undefined, d: number) =>
          x === undefined ? d : x < 0 ? Math.max(0, len + x) : Math.min(len, x);
        if (s.st === 0) throw new ToolError("A slice step can't be 0.");
        if (s.st > 0)
          for (let i = norm(s.s, 0); i < norm(s.e, len); i += s.st) next.push({ path: step(h.path, i), value: v[i]! });
        else
          for (
            let i = s.s === undefined ? len - 1 : norm(s.s, 0);
            i > (s.e === undefined ? -1 : norm(s.e, 0));
            i += s.st
          )
            if (i < len) next.push({ path: step(h.path, i), value: v[i]! });
      } else if (s.t === "filter") {
        for (const c of kids(h)) if (evalFilter(s.f, c.value, root)) next.push(c);
      }
    }
    cur = next;
  }
  return cur;
}
