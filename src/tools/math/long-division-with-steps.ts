import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { dividend: string; divisor: string };

const OVER = "̅";
function read(v: unknown, what: string) {
  const s = String(v ?? "")
    .replace(/[\s,_]/g, "")
    .replace(/−/g, "-");
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s);
  if (!m) throw new ToolError(`The ${what} must be a number, like 1234 or 7.5.`);
  if (m[2]!.length + (m[3] ?? "").length > 30) throw new ToolError(`The ${what} can have at most 30 digits.`);
  return { neg: m[1] === "-", n: BigInt(m[2]! + (m[3] ?? "")), places: (m[3] ?? "").length };
}

// The school method, digit by digit, then on past the point until the remainder repeats (a repeating block is marked
// with a bar) or 50 places. Checks: 1234 ÷ 7 = 176 r 2 = 176.285714 repeating; 1 ÷ 6 = 0.16 repeating.
const def = calc<Opt>({
  id: "long-division-with-steps",
  name: "Long Division with Steps",
  category: "Math",
  keywords: [
    "long division",
    "division with remainder",
    "long division steps",
    "repeating decimal",
    "divide step by step",
    "quotient and remainder",
  ],
  about:
    "Divide one number by another the long way, with every step shown: divide, multiply, subtract, bring down. Gives the quotient and remainder and the decimal, with any repeating part marked.",
  options: {
    defaults: { dividend: "1234", divisor: "7" },
    fields: [
      { key: "dividend", label: "Dividend (the number being divided)", type: "text" },
      { key: "divisor", label: "Divisor", type: "text" },
    ],
  },
  async run(_, o) {
    const a = read(o.dividend, "dividend");
    const b = read(o.divisor, "divisor");
    if (b.n === 0n) throw new ToolError("Can't divide by zero.");
    const k = Math.max(a.places, b.places);
    const N = a.n * 10n ** BigInt(k - a.places);
    const D = b.n * 10n ** BigInt(k - b.places);
    const steps: string[][] = [];
    const step = (cur: bigint) => {
      const q = cur / D;
      if (steps.length < 60)
        steps.push([
          String(steps.length + 1),
          String(cur),
          `${cur} ÷ ${D} = ${q}`,
          `${q} × ${D} = ${q * D}`,
          `${cur} − ${q * D} = ${cur - q * D}`,
        ]);
      return cur - q * D;
    };
    const digits = String(N);
    let cur = 0n;
    let i = 0;
    while (i < digits.length - 1 && cur * 10n + BigInt(digits[i]!) < D) cur = cur * 10n + BigInt(digits[i++]!);
    for (; i < digits.length; i++) cur = step(cur * 10n + BigInt(digits[i]!));
    const whole = N / D;
    const rem = cur;
    const places: string[] = [];
    const seen = new Map<bigint, number>();
    let start = -1;
    let r = rem;
    while (r !== 0n && places.length < 50) {
      if (seen.has(r)) {
        start = seen.get(r)!;
        break;
      }
      seen.set(r, places.length);
      places.push(String((r * 10n) / D));
      r = step(r * 10n);
    }
    if (r !== 0n && start < 0 && seen.has(r)) start = seen.get(r)!;
    const sign = a.neg !== b.neg && N !== 0n ? "−" : "";
    const dec = !places.length
      ? ""
      : start >= 0
        ? "." +
          places.slice(0, start).join("") +
          places
            .slice(start)
            .map((d) => d + OVER)
            .join("")
        : "." + places.join("") + (r !== 0n ? "…" : "");
    const rows: [string, string][] = [];
    if (!k) rows.push(["Quotient and remainder", `${sign}${whole} remainder ${rem}`]);
    if (start >= 0)
      rows.push([
        "Repeating part",
        `${places.slice(start).join("")} (${places.length - start} digit${places.length - start > 1 ? "s" : ""})`,
      ]);
    if (k) rows.push(["Clearing the decimals", `Multiply both by ${10n ** BigInt(k)}: ${N} ÷ ${D}`]);
    rows.push(["Check", `${D} × ${whole} + ${rem} = ${D * whole + rem}`]);
    return {
      primary: { label: "quotient", value: `${sign}${whole}${dec}` },
      rows,
      table: { caption: "Steps", head: ["Step", "Number", "Divide", "Multiply", "Subtract"], rows: steps },
      note:
        r !== 0n && start < 0
          ? "Stopped at 50 decimal places before the digits repeated."
          : steps.length >= 60
            ? "Showing the first 60 steps."
            : undefined,
    };
  },
  examples: [
    {
      name: "1234 ÷ 7",
      input: null,
      expect: (o) =>
        o.primary.value === `176.${[..."285714"].map((d) => d + OVER).join("")}` &&
        row(o, "Quotient and remainder") === "176 remainder 2" &&
        o.table!.rows[0]![2] === "12 ÷ 7 = 1" &&
        row(o, "Repeating part") === "285714 (6 digits)",
    },
    {
      name: "terminating",
      input: null,
      opts: { dividend: "10", divisor: "4" },
      expect: (o) => o.primary.value === "2.5" && row(o, "Quotient and remainder") === "2 remainder 2",
    },
    {
      name: "one sixth",
      input: null,
      opts: { dividend: "1", divisor: "6" },
      expect: (o) => o.primary.value === `0.16${OVER}`,
    },
    {
      name: "decimals",
      input: null,
      opts: { dividend: "7.5", divisor: "0.25" },
      expect: (o) => o.primary.value === "30" && row(o, "Clearing the decimals") === "Multiply both by 100: 750 ÷ 25",
    },
    {
      name: "edge: negative",
      input: null,
      opts: { dividend: "-9", divisor: "2" },
      expect: (o) => o.primary.value === "−4.5",
    },
    { name: "invalid: zero", input: null, opts: { divisor: "0" }, error: "divide by zero" },
  ],
});
export default def;
