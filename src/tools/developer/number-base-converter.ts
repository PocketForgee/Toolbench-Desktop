import { ToolError, type Stat, type ToolDef } from "../../core/types";

type Opt = { from: "auto" | "2" | "8" | "10" | "16" | "36"; group: boolean };

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
const PREFIX = { x: 16, b: 2, o: 8 };

/** Any length, any base 2–36, via BigInt. Accepts 0x / 0b / 0o prefixes, _ and spaces. */
export function parseBase(text: string, from: number | "auto"): bigint {
  let s = text
    .trim()
    .toLowerCase()
    .replace(/[_\s,]/g, "");
  let neg = false;
  if (s.startsWith("-") || s.startsWith("−")) {
    neg = true;
    s = s.slice(1);
  }
  let base = from === "auto" ? 10 : from;
  const pre = /^0([xbo])/.exec(s);
  const preBase = pre ? PREFIX[pre[1] as keyof typeof PREFIX] : 0;
  // "0b1" in base 16 is three hex digits, so a prefix counts only when it agrees.
  if (pre && (from === "auto" || from === preBase)) {
    base = preBase;
    s = s.slice(2);
  }
  if (!s) throw new ToolError("Type a number.");
  if (s.includes(".")) throw new ToolError("Whole numbers only; fractions aren't converted.");
  // BigInt parsing is quadratic; a 10 MB paste would hang.
  if (s.length > 10_000) throw new ToolError("Numbers up to 10,000 digits are converted.");
  let n = 0n;
  const b = BigInt(base);
  for (const c of s) {
    const d = DIGITS.indexOf(c);
    if (d < 0 || d >= base) throw new ToolError(`“${c}” isn't a digit in base ${base}.`);
    n = n * b + BigInt(d);
  }
  return neg ? -n : n;
}

const grouped = (s: string, size: number) => {
  const neg = s.startsWith("-");
  const d = neg ? s.slice(1) : s;
  const parts: string[] = [];
  for (let i = d.length; i > 0; i -= size) parts.unshift(d.slice(Math.max(0, i - size), i));
  return (neg ? "-" : "") + parts.join(size === 3 ? "," : " ");
};

const def: ToolDef<string, Stat[], Opt> = {
  id: "number-base-converter",
  name: "Number Base Converter",
  category: "Developer",
  template: "converter",
  keywords: ["binary", "hex", "octal", "decimal", "base 36", "radix", "convert", "number base"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about: "A whole number in binary, octal, decimal, hex and base 36, any length. Tap a result to copy it.",
  options: {
    defaults: { from: "auto", group: false },
    fields: [
      {
        key: "from",
        label: "Input base",
        type: "chips",
        choices: [
          ["auto", "Auto"],
          ["2", "2"],
          ["8", "8"],
          ["10", "10"],
          ["16", "16"],
          ["36", "36"],
        ],
      },
      { key: "group", label: "Group digits", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return [];
    const from = ["2", "8", "10", "16", "36"].includes(o.from) ? Number(o.from) : "auto";
    const n = parseBase(text, from);
    const g = o.group === true;
    const fmt = (base: number, size: number) => {
      const s = n.toString(base);
      return g ? grouped(s, size) : s;
    };
    return [
      { label: "Decimal", value: fmt(10, 3) },
      { label: "Hex", value: fmt(16, 4).toUpperCase() },
      { label: "Binary", value: fmt(2, 4) },
      { label: "Octal", value: fmt(8, 3) },
      { label: "Base 36", value: fmt(36, 4) },
      { label: "Bits", value: String(n < 0n ? (-n).toString(2).length : n.toString(2).length) },
    ];
  },
  examples: [
    {
      name: "hex prefix",
      input: "0xFF",
      expect: [
        { label: "Decimal", value: "255" },
        { label: "Hex", value: "FF" },
        { label: "Binary", value: "11111111" },
        { label: "Octal", value: "377" },
        { label: "Base 36", value: "73" },
        { label: "Bits", value: "8" },
      ],
    },
    {
      name: "edge: beyond 2^53, grouped",
      input: "18446744073709551615",
      opts: { group: true },
      expect: (o) =>
        o[0]!.value === "18,446,744,073,709,551,615" && o[1]!.value === "FFFF FFFF FFFF FFFF" && o[5]!.value === "64",
    },
    { name: "edge: negative binary", input: "-1010", opts: { from: "2" }, expect: (o) => o[0]!.value === "-10" },
    { name: "invalid: 9 in octal", input: "19", opts: { from: "8" }, error: "isn't a digit in base 8" },
  ],
};
export default def;
