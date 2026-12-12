import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { s: string; u: string; v: string; a: string; t: string };
type K = "s" | "u" | "v" | "a" | "t";

const f = (x: number) => String(+x.toPrecision(6)).replace("-", "−");

/** Every full set (s, u, v, a, t) consistent with three known values; t ≥ 0. */
export function suvat(k: Partial<Record<K, number>>): Record<K, number>[] {
  const { s, u, v, a, t } = k;
  const has = (...x: (number | undefined)[]) => x.every((y) => y !== undefined);
  const out: Record<K, number>[] = [];
  const push = (S: number, U: number, V: number, A: number, T: number) => {
    if ([S, U, V, A, T].every(Number.isFinite) && T >= -1e-12) out.push({ s: S, u: U, v: V, a: A, t: Math.max(0, T) });
  };
  if (has(u, a, t)) push(u! * t! + 0.5 * a! * t! * t!, u!, u! + a! * t!, a!, t!);
  else if (has(u, v, t)) push(((u! + v!) * t!) / 2, u!, v!, t! ? (v! - u!) / t! : NaN, t!);
  else if (has(v, a, t)) push(v! * t! - 0.5 * a! * t! * t!, v! - a! * t!, v!, a!, t!);
  else if (has(s, u, t)) push(s!, u!, (2 * s!) / t! - u!, (2 * (s! - u! * t!)) / (t! * t!), t!);
  else if (has(s, v, t)) push(s!, (2 * s!) / t! - v!, v!, (2 * (v! * t! - s!)) / (t! * t!), t!);
  else if (has(s, a, t)) push(s!, s! / t! - (a! * t!) / 2, s! / t! + (a! * t!) / 2, a!, t!);
  else if (has(s, u, v))
    push(s!, u!, v!, s! ? (v! * v! - u! * u!) / (2 * s!) : NaN, u! + v! ? (2 * s!) / (u! + v!) : NaN);
  else if (has(u, v, a)) push(a! ? (v! * v! - u! * u!) / (2 * a!) : NaN, u!, v!, a!, a! ? (v! - u!) / a! : NaN);
  else if (has(s, u, a)) {
    const d = u! * u! + 2 * a! * s!;
    if (d < 0) throw new ToolError("No real answer: the object never covers that distance.");
    if (a === 0) push(s!, u!, u!, 0, s! / u!);
    else for (const V of d === 0 ? [0] : [Math.sqrt(d), -Math.sqrt(d)]) push(s!, u!, V, a!, (V - u!) / a!);
  } else if (has(s, v, a)) {
    const d = v! * v! - 2 * a! * s!;
    if (d < 0) throw new ToolError("No real answer for those values.");
    if (a === 0) push(s!, v!, v!, 0, s! / v!);
    else for (const U of d === 0 ? [0] : [Math.sqrt(d), -Math.sqrt(d)]) push(s!, U, v!, a!, (v! - U) / a!);
  }
  return out;
}

// The five SUVAT equations for constant acceleration. Checks: u 0, a 9.81, t 3 → s 44.145, v 29.43; s 100, u 20,
// a −2 → v 0 at t 10 (the other root, t 10 too, is the same moment); u 10, v 30, t 4 → a 5, s 80.
const def = calc<Opt>({
  id: "kinematics-solver-suvat",
  name: "Kinematics Solver (SUVAT)",
  category: "Student",
  keywords: [
    "suvat",
    "kinematics calculator",
    "equations of motion",
    "displacement velocity acceleration",
    "free fall calculator",
    "physics motion",
  ],
  about:
    "Constant-acceleration motion: give any three of displacement s, initial velocity u, final velocity v, acceleration a and time t, and get the other two, with every valid answer.",
  options: {
    defaults: { s: "", u: "0", v: "", a: "9.81", t: "3" },
    fields: [
      { key: "s", label: "s, displacement (m)", type: "text", placeholder: "leave empty if unknown" },
      { key: "u", label: "u, initial velocity (m/s)", type: "text" },
      { key: "v", label: "v, final velocity (m/s)", type: "text" },
      { key: "a", label: "a, acceleration (m/s²)", type: "text" },
      { key: "t", label: "t, time (s)", type: "text" },
    ],
  },
  async run(_, o) {
    const k: Partial<Record<K, number>> = {};
    for (const key of ["s", "u", "v", "a", "t"] as K[]) {
      const raw = String(o[key] ?? "")
        .trim()
        .replace("−", "-");
      if (!raw) continue;
      const n = Number(raw);
      if (!Number.isFinite(n) || Math.abs(n) > 1e12) throw new ToolError(`${key} must be a number.`);
      k[key] = n;
    }
    if (Object.keys(k).length !== 3)
      throw new ToolError("Give exactly three of s, u, v, a and t, and leave the other two empty.");
    if (k.t !== undefined && k.t < 0) throw new ToolError("Time can't be negative.");
    const sols = suvat(k);
    if (!sols.length) throw new ToolError("Those values don't fit constant acceleration (or need a time below 0).");
    const show = (x: Record<K, number>) =>
      `s ${f(x.s)} m, u ${f(x.u)} m/s, v ${f(x.v)} m/s, a ${f(x.a)} m/s², t ${f(x.t)} s`;
    const unknown = (["s", "u", "v", "a", "t"] as K[]).filter((x) => k[x] === undefined);
    const unit: Record<K, string> = { s: "m", u: "m/s", v: "m/s", a: "m/s²", t: "s" };
    return {
      primary: {
        label: unknown.join(" and "),
        value: unknown.map((x) => `${x} = ${f(sols[0]![x])} ${unit[x]}`).join(", "),
      },
      rows: sols.map((x, i) => [sols.length > 1 ? `Answer ${i + 1}` : "All five", show(x)] as [string, string]),
      note:
        sols.length > 1 ? "Two answers: the object passes the same point twice (going and coming back)." : undefined,
    };
  },
  examples: [
    { name: "free fall for 3 s", input: null, expect: (o) => o.primary.value === "s = 44.145 m, v = 29.43 m/s" },
    {
      name: "from speeds and time",
      input: null,
      opts: { s: "", u: "10", v: "30", a: "", t: "4" },
      expect: (o) => o.primary.value === "s = 80 m, a = 5 m/s²",
    },
    {
      name: "edge: thrown up, two times at 10 m",
      input: null,
      opts: { s: "10", u: "15", v: "", a: "-9.81", t: "" },
      expect: (o) =>
        o.rows!.length === 2 &&
        row(o, "Answer 1")!.includes("t 0.982002 s") &&
        row(o, "Answer 2")!.includes("t 2.0761 s"),
    },
    {
      name: "invalid: only two known",
      input: null,
      opts: { s: "", u: "0", v: "", a: "", t: "3" },
      error: "exactly three",
    },
    {
      name: "invalid: never gets there",
      input: null,
      opts: { s: "100", u: "5", v: "", a: "-1", t: "" },
      error: "No real answer",
    },
  ],
});
export default def;
