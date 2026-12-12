import { ToolError, type CalcResult, type ToolDef } from "../../core/types";

// Everything goes through the inside circumference in mm (ISO 8653: the EU size is that number).
// US/Canada: inside diameter = 11.63 mm + 0.8128 mm × size. UK/Australia: A = 37.8 mm, +1.25 mm a letter,
// half letters +0.625 mm; after Z come Z+1, Z+2… India (jewellers' charts): size ≈ circumference − 40 mm.
type Opt = { system: "us" | "uk" | "eu" | "in" | "dia"; size: string };

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function ukToMm(s: string): number {
  const m = /^\s*([A-Za-z])\s*(?:\+\s*(\d))?\s*(½|1\/2|\.5)?\s*$/.exec(s);
  if (!m) throw new ToolError("UK sizes are letters, like N or N½ (Z+1 after Z).");
  const i = LETTERS.indexOf(m[1]!.toUpperCase()) + (m[2] ? Number(m[2]) : 0);
  if (m[2] && m[1]!.toUpperCase() !== "Z") throw new ToolError("Only Z takes a +, like Z+2.");
  return 37.8 + 1.25 * i + (m[3] ? 0.625 : 0);
}

function mmToUk(c: number) {
  const steps = Math.round((c - 37.8) / 0.625);
  const i = Math.floor(steps / 2);
  const h = steps % 2 ? "½" : "";
  return (i < 26 ? LETTERS[i]! : `Z+${i - 25}`) + h;
}

const def: ToolDef<null, CalcResult, Opt> = {
  id: "ring-size-converter",
  name: "Ring Size Converter",
  category: "Utilities",
  template: "calculator",
  keywords: [
    "ring size converter",
    "us ring size to uk",
    "indian ring size",
    "ring size mm",
    "ring diameter",
    "eu ring size",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Converts ring sizes between US/Canada, UK/Australia letters, EU (ISO), India, and the inside diameter or circumference in millimetres.",
  options: {
    defaults: { system: "us", size: "7" },
    fields: [
      {
        key: "system",
        label: "I know my",
        type: "select",
        choices: [
          ["us", "US / Canada size"],
          ["uk", "UK / Australia letter"],
          ["eu", "EU size (circumference mm)"],
          ["in", "India size"],
          ["dia", "Inside diameter (mm)"],
        ],
      },
      { key: "size", label: "Size", type: "text", placeholder: "7 or N½" },
    ],
  },
  async run(_, o) {
    const s = String(o.size ?? "").trim();
    if (!s) throw new ToolError("Enter a size.");
    let c: number;
    if (o.system === "uk") c = ukToMm(s);
    else {
      const v = Number(s.replace(",", ".").replace("½", ".5"));
      if (!Number.isFinite(v)) throw new ToolError("Enter a number, like 7 or 7.5.");
      c =
        o.system === "us"
          ? Math.PI * (11.63 + 0.8128 * v)
          : o.system === "dia"
            ? Math.PI * v
            : o.system === "in"
              ? v + 40
              : v;
    }
    if (!(c >= 37.8 && c <= 76)) throw new ToolError("That's outside ring sizes (38–76 mm around).");
    const d = c / Math.PI;
    const us = Math.round(((d - 11.63) / 0.8128) * 4) / 4;
    return {
      primary: { label: "Inside diameter", value: `${d.toFixed(1)} mm` },
      rows: [
        ["US / Canada", String(us)],
        ["UK / Australia", mmToUk(c)],
        ["EU / ISO", String(Math.round(c))],
        ["India", String(Math.round(c - 40))],
        ["Circumference", `${c.toFixed(1)} mm`],
      ],
    };
  },
  examples: [
    {
      name: "US 7 is 17.3 mm, UK N½, EU 54",
      input: null,
      expect: (o) => o.primary.value === "17.3 mm" && o.rows![1]![1] === "N½" && o.rows![2]![1] === "54",
    },
    { name: "UK N is US 6¾", input: null, opts: { system: "uk", size: "N" }, expect: (o) => o.rows![0]![1] === "6.75" },
    {
      name: "edge: India 12 is 52 mm around",
      input: null,
      opts: { system: "in", size: "12" },
      expect: (o) => o.rows![4]![1] === "52.0 mm",
    },
    { name: "invalid: UK size 7", input: null, opts: { system: "uk", size: "7" }, error: "letters" },
  ],
};
export default def;
