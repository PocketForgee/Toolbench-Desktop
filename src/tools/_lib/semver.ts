// Semantic Versioning 2.0.0 (semver.org) and npm's range syntax (node-semver).
import { ToolError } from "../../core/types";

export type Ver = { major: number; minor: number; patch: number; pre: (string | number)[]; build: string[] };

// The official regex from semver.org, with an optional leading "v" or "=" as npm allows.
const RE =
  /^[v=]?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

export function tryParse(s: string): Ver | null {
  const m = RE.exec(s.trim());
  if (!m) return null;
  const n = (x: string) => Number(x);
  if ([m[1], m[2], m[3]].some((x) => n(x!) > Number.MAX_SAFE_INTEGER)) return null;
  return {
    major: n(m[1]!),
    minor: n(m[2]!),
    patch: n(m[3]!),
    pre: m[4] ? m[4].split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [],
    build: m[5] ? m[5].split(".") : [],
  };
}

export function parse(s: string): Ver {
  const v = tryParse(s);
  if (!v)
    throw new ToolError(
      `“${s.trim().slice(0, 40)}” isn't a semantic version: it needs MAJOR.MINOR.PATCH, like 1.4.2 or 2.0.0-beta.1.`,
    );
  return v;
}

export const format = (v: Ver) =>
  `${v.major}.${v.minor}.${v.patch}${v.pre.length ? "-" + v.pre.join(".") : ""}${v.build.length ? "+" + v.build.join(".") : ""}`;

/** Precedence per semver.org §11: build metadata is ignored; a pre-release sorts before its release. */
export function compare(a: Ver, b: Ver): number {
  for (const k of ["major", "minor", "patch"] as const) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  if (!a.pre.length || !b.pre.length) return a.pre.length ? -1 : b.pre.length ? 1 : 0;
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i],
      y = b.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    if (typeof x === "number" && typeof y === "number") return x < y ? -1 : 1;
    if (typeof x === "number") return -1;
    if (typeof y === "number") return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

export type Bump = "major" | "minor" | "patch" | "premajor" | "preminor" | "prepatch" | "prerelease";

/** npm version's rules: 1.2.3-beta.1 → patch → 1.2.3; prerelease 1.2.3 → 1.2.4-<id>.0. */
export function bump(v: Ver, kind: Bump, id = ""): Ver {
  const pre = (): (string | number)[] => (id ? [id, 0] : [0]);
  const base = { ...v, build: [] as string[] };
  switch (kind) {
    case "major":
      return v.minor === 0 && v.patch === 0 && v.pre.length
        ? { ...base, pre: [] }
        : { ...base, major: v.major + 1, minor: 0, patch: 0, pre: [] };
    case "minor":
      return v.patch === 0 && v.pre.length ? { ...base, pre: [] } : { ...base, minor: v.minor + 1, patch: 0, pre: [] };
    case "patch":
      return v.pre.length ? { ...base, pre: [] } : { ...base, patch: v.patch + 1, pre: [] };
    case "premajor":
      return { ...base, major: v.major + 1, minor: 0, patch: 0, pre: pre() };
    case "preminor":
      return { ...base, minor: v.minor + 1, patch: 0, pre: pre() };
    case "prepatch":
      return { ...base, patch: v.patch + 1, pre: pre() };
    case "prerelease": {
      if (!v.pre.length) return { ...base, patch: v.patch + 1, pre: pre() };
      const p = [...v.pre];
      if (id && p[0] !== id) return { ...base, pre: pre() };
      let last = p.length - 1;
      while (last >= 0 && typeof p[last] !== "number") last--;
      if (last < 0) p.push(0);
      else p[last] = (p[last] as number) + 1;
      return { ...base, pre: p };
    }
  }
}

// ---------- Ranges (node-semver) ----------
type Cmp = { op: "<" | "<=" | ">" | ">=" | "="; v: Ver };
const V = (major: number, minor: number, patch: number, pre: (string | number)[] = []): Ver => ({
  major,
  minor,
  patch,
  pre,
  build: [],
});
const isX = (s: string | undefined) => s === undefined || s === "" || /^[xX*]$/.test(s);

/** A partial version (1, 1.2, 1.x, 1.2.3-rc.1) as numbers, with undefined for the missing or wildcard parts. */
function partial(s: string) {
  const m = /^[v=]?(\d+|[xX*])?(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(
    s,
  );
  if (!m) throw new ToolError(`“${s}” isn't a version or range part.`);
  const num = (x: string | undefined) => (isX(x) ? undefined : Number(x));
  const pre = m[4] ? m[4].split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [];
  return {
    M: num(m[1]),
    m: m[1] && !isX(m[1]) ? num(m[2]) : undefined,
    p: m[2] && !isX(m[2]) ? num(m[3]) : undefined,
    pre,
  };
}

function expand(token: string): Cmp[] {
  const op = /^(<=|>=|<|>|=|\^|~>?)?\s*(.*)$/s.exec(token)!;
  const kind = op[1] ?? "";
  const { M, m, p, pre } = partial(op[2]!);
  if (M === undefined) return kind === "<" || kind === ">" ? [{ op: "<", v: V(0, 0, 0, [0]) }] : [];
  if (kind === "^") {
    const lo = { op: ">=" as const, v: V(M, m ?? 0, p ?? 0, pre) };
    const hi =
      M > 0 || m === undefined
        ? V(M + 1, 0, 0, [0])
        : m > 0 || p === undefined
          ? V(0, m + 1, 0, [0])
          : V(0, 0, p + 1, [0]);
    return [lo, { op: "<", v: hi }];
  }
  if (kind.startsWith("~")) {
    const lo = { op: ">=" as const, v: V(M, m ?? 0, p ?? 0, pre) };
    return [lo, { op: "<", v: m === undefined ? V(M + 1, 0, 0, [0]) : V(M, m + 1, 0, [0]) }];
  }
  const full = m !== undefined && p !== undefined;
  if (full) return [{ op: (kind || "=") as Cmp["op"], v: V(M, m, p, pre) }];
  // Partial versions: 1.2 means >=1.2.0 <1.3.0; >1.2 means >=1.3.0; <=1.2 means <1.3.0.
  const next = m === undefined ? V(M + 1, 0, 0, [0]) : V(M, m + 1, 0, [0]);
  const low = V(M, m ?? 0, 0);
  switch (kind) {
    case ">":
      // Lower bounds carry no -0, so pre-releases of the next version stay out (node-semver).
      return [{ op: ">=", v: V(next.major, next.minor, 0) }];
    case ">=":
      return [{ op: ">=", v: low }];
    case "<":
      return [{ op: "<", v: V(low.major, low.minor, 0, [0]) }];
    case "<=":
      return [{ op: "<", v: next }];
    default:
      return [
        { op: ">=", v: low },
        { op: "<", v: next },
      ];
  }
}

export function parseRange(range: string): Cmp[][] {
  const r = range.trim() || "*";
  // npm drops ">=0.0.0" (what "*" and ">=0.x" become) as "any"; if one || set is then empty, the whole
  // range is just "*", which matches no pre-release.
  const isAny = (c: Cmp) => c.op === ">=" && !c.v.major && !c.v.minor && !c.v.patch && !c.v.pre.length;
  const sets = parseSets(r).map((set) => set.filter((c) => !isAny(c)));
  return sets.length > 1 && sets.some((s) => !s.length) ? [[]] : sets;
}

function parseSets(r: string): Cmp[][] {
  return r.split("||").map((alt) => {
    const a = alt.trim().replace(/(<=|>=|<|>|=|\^|~>?)\s+/g, "$1");
    const hyphen = /^(\S+)\s+-\s+(\S+)$/.exec(a);
    if (hyphen) {
      const lo = partial(hyphen[1]!),
        hi = partial(hyphen[2]!);
      const out: Cmp[] = [{ op: ">=", v: V(lo.M ?? 0, lo.m ?? 0, lo.p ?? 0, lo.pre) }];
      if (hi.M !== undefined)
        out.push(
          hi.m === undefined
            ? { op: "<", v: V(hi.M + 1, 0, 0, [0]) }
            : hi.p === undefined
              ? { op: "<", v: V(hi.M, hi.m + 1, 0, [0]) }
              : { op: "<=", v: V(hi.M, hi.m, hi.p, hi.pre) },
        );
      return out;
    }
    return a ? a.split(/\s+/).flatMap(expand) : [];
  });
}

const test = (c: Cmp, v: Ver) => {
  const d = compare(v, c.v);
  return c.op === "=" ? d === 0 : c.op === "<" ? d < 0 : c.op === "<=" ? d <= 0 : c.op === ">" ? d > 0 : d >= 0;
};

/** npm's rule: a pre-release only matches when some comparator names a pre-release of the same x.y.z. */
export function satisfies(v: Ver, range: Cmp[][]): boolean {
  return range.some((set) => {
    if (!set.every((c) => test(c, v))) return false;
    if (!v.pre.length) return true;
    return set.some(
      (c) =>
        c.v.pre.length > 0 &&
        !(c.v.pre.length === 1 && c.v.pre[0] === 0 && c.op === "<") &&
        c.v.major === v.major &&
        c.v.minor === v.minor &&
        c.v.patch === v.patch,
    );
  });
}
