// mathjs for the calculator and maths tools (loaded with them only). Degrees mode swaps the trig functions per call.
import { all, create, type MathJsInstance } from "mathjs";
import { ToolError } from "../../core/types";

let plain: MathJsInstance | null = null;
let big: MathJsInstance | null = null;
/** One instance with float numbers, one with 64-digit BigNumbers (created on first use). */
export function mathjs(bigNumbers = false): MathJsInstance {
  if (bigNumbers) return (big ??= create(all!, { number: "BigNumber", precision: 64 }));
  return (plain ??= create(all!));
}

const TRIG = ["sin", "cos", "tan", "sec", "csc", "cot"] as const;
const ARC = ["asin", "acos", "atan", "asec", "acsc", "acot"] as const;

/** A scope whose trig functions take and give degrees. Symbols in the scope win over mathjs's own. */
export function degreeScope(m: MathJsInstance): Map<string, unknown> {
  const s = new Map<string, unknown>();
  const toRad = (x: unknown) => m.multiply(x as number, m.divide(m.pi, 180) as number);
  const toDeg = (x: unknown) => m.multiply(x as number, m.divide(180, m.pi) as number);
  const fns = m as unknown as Record<string, (x: unknown, y?: unknown) => unknown>;
  for (const f of TRIG) s.set(f, (x: unknown) => fns[f]!(toRad(x)));
  for (const f of ARC) s.set(f, (x: unknown) => toDeg(fns[f]!(x)));
  s.set("atan2", (y: unknown, x: unknown) => toDeg(fns.atan2!(y, x)));
  return s;
}

/** Expression results as text: numbers to `precision` significant digits, matrices, complex numbers and units as mathjs writes them. */
export function show(m: MathJsInstance, v: unknown, precision = 14): string {
  if (v === undefined) return "";
  if (typeof v === "function") return `function ${(v as { syntax?: string }).syntax ?? ""}`.trim();
  if (typeof v === "boolean") return String(v);
  if (typeof v === "number" && !Number.isFinite(v)) return Number.isNaN(v) ? "not a number" : v > 0 ? "∞" : "−∞";
  return m.format(v, { precision, lowerExp: -9, upperExp: 15 }).replace(/(\d)e\+?(-?\d+)/g, "$1 × 10^$2");
}

/** mathjs messages are fine to show, but every error must reach the user as a ToolError. */
export function run<T>(f: () => T): T {
  try {
    return f();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new ToolError(msg.replace(/\s*\(char \d+\)/, "").replace(/^Undefined symbol (\w+)$/, "Unknown name: $1"));
  }
}
