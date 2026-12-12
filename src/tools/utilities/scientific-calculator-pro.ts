import { ToolError, type ToolDef } from "../../core/types";
import { degreeScope, mathjs, run, show } from "../_lib/mathx";

type Opt = { angle: "deg" | "rad"; big: boolean };

/** Each line in one shared scope, so a line can use what the lines above it defined. */
export function sheet(text: string, o: Opt) {
  const m = mathjs(o.big === true);
  const scope = o.angle === "rad" ? new Map<string, unknown>() : degreeScope(m);
  const out: string[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) {
      out.push(raw.trim() ? raw.trim() : "");
      continue;
    }
    try {
      const src = line
        .replace(/×/g, "*")
        .replace(/÷/g, "/")
        .replace(/−/g, "-")
        .replace(/π/g, "pi")
        .replace(/√/g, "sqrt");
      out.push(
        `${line}  →  ${show(
          m,
          run(() => m.evaluate(src, scope)),
        )}`,
      );
    } catch (e) {
      out.push(`${line}  →  ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return out.join("\n");
}

const def: ToolDef<string, string, Opt> = {
  id: "scientific-calculator-pro",
  name: "Scientific Calculator Pro",
  category: "Utilities",
  template: "text",
  keywords: ["calculator notepad", "variables", "matrix", "complex numbers", "unit math", "big numbers"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A calculator sheet: one sum a line, with variables (r = 5), your own functions (f(x) = x^2 + 1), matrices, complex numbers (2 + 3i), units (60 mi/h to km/h) and 64-digit numbers.",
  options: {
    defaults: { angle: "deg", big: false },
    fields: [
      {
        key: "angle",
        label: "Angles",
        type: "segmented",
        choices: [
          ["deg", "Degrees"],
          ["rad", "Radians"],
        ],
      },
      { key: "big", label: "64-digit numbers", type: "toggle", hint: "Slower; for exact large and long decimals" },
    ],
  },
  async run(input, o) {
    const text = String(input ?? "");
    if (!text.trim()) throw new ToolError("Type a sum on each line, like r = 5 then pi r^2.");
    if (text.length > 20_000 || text.split("\n").length > 500) throw new ToolError("Enter up to 500 lines.");
    if (o.angle !== "deg" && o.angle !== "rad") throw new ToolError("Pick degrees or radians.");
    return sheet(text, o);
  },
  examples: [
    { name: "variables carry down", input: "r = 5\npi r^2", expect: "r = 5  →  5\npi r^2  →  78.539816339745" },
    {
      name: "units, complex and matrices",
      input: "60 mi/h to km/h\nsqrt(-4)\ndet([1, 2; 3, 4])",
      expect: "60 mi/h to km/h  →  96.56064 km / h\nsqrt(-4)  →  2i\ndet([1, 2; 3, 4])  →  -2",
    },
    {
      name: "edge: 64-digit numbers keep 0.1 + 0.2 exact",
      input: "0.1 + 0.2",
      opts: { big: true },
      expect: "0.1 + 0.2  →  0.3",
    },
    {
      name: "edge: an error stays on its own line",
      input: "1 +\n2 + 2",
      expect: (o: string) => o.endsWith("2 + 2  →  4") && o.startsWith("1 +  →  "),
    },
    { name: "invalid: nothing typed", input: "  ", error: "Type a sum" },
  ],
};
export default def;
