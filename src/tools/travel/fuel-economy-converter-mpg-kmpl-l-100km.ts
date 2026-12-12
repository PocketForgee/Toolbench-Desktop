import { ToolError, type ToolDef } from "../../core/types";
import type { ConvertInput } from "../../templates/Converter";

// Everything goes through km per litre. 1 mile = 1.609344 km; US gallon 3.785411784 L; UK gallon 4.54609 L (exact).
// L/100 km and gallons per 100 miles are the reciprocal kind: the bigger the number, the thirstier the car.
const MI = 1.609344;
const toKmL: Record<string, (v: number) => number> = {
  kmL: (v) => v,
  L100: (v) => 100 / v,
  mpgUS: (v) => (v * MI) / 3.785411784,
  mpgUK: (v) => (v * MI) / 4.54609,
  miL: (v) => v * MI,
};
const fromKmL: Record<string, (k: number) => number> = {
  kmL: (k) => k,
  L100: (k) => 100 / k,
  mpgUS: (k) => (k * 3.785411784) / MI,
  mpgUK: (k) => (k * 4.54609) / MI,
  miL: (k) => k / MI,
};

const def: ToolDef<ConvertInput, number, Record<string, never>> = {
  id: "fuel-economy-converter-mpg-kmpl-l-100km",
  name: "Fuel Economy Converter (mpg/kmpl/L-100km)",
  category: "Travel",
  template: "converter",
  keywords: [
    "mpg to kmpl",
    "l/100km to mpg",
    "kmpl to l/100km",
    "mileage converter",
    "fuel efficiency",
    "uk mpg vs us mpg",
  ],
  io: { in: "number", out: "number" },
  platforms: ["windows", "android"],
  about:
    "Converts car mileage between km per litre, litres per 100 km, and US or UK miles per gallon (a UK gallon is 20% bigger).",
  converter: {
    groups: {
      fuel: {
        label: "Fuel economy",
        units: [
          ["kmL", "Kilometres per litre (kmpl)"],
          ["L100", "Litres per 100 km"],
          ["mpgUS", "Miles per gallon (US)"],
          ["mpgUK", "Miles per gallon (UK)"],
          ["miL", "Miles per litre"],
        ],
      },
    },
  },
  async run({ value, from, to }) {
    if (!Number.isFinite(value)) throw new ToolError("Enter a number, like 15.");
    if (!(value > 0)) throw new ToolError("Enter a value above 0.");
    if (!Object.hasOwn(toKmL, from) || !Object.hasOwn(fromKmL, to)) throw new ToolError("Pick fuel economy units.");
    return fromKmL[to]!(toKmL[from]!(value));
  },
  examples: [
    {
      name: "100 km/h car at 20 kmpl uses 5 L/100 km",
      input: { group: "fuel", value: 20, from: "kmL", to: "L100" },
      expect: 5,
    },
    {
      name: "30 US mpg is 7.84 L/100 km",
      input: { group: "fuel", value: 30, from: "mpgUS", to: "L100" },
      expect: (o: unknown) => Math.abs((o as number) - 7.840486111111) < 1e-9,
    },
    {
      name: "edge: 40 UK mpg is 33.31 US mpg",
      input: { group: "fuel", value: 40, from: "mpgUK", to: "mpgUS" },
      expect: (o: unknown) => Math.abs((o as number) - 33.306967385) < 1e-8,
    },
    { name: "invalid: zero", input: { group: "fuel", value: 0, from: "kmL", to: "L100" }, error: "above 0" },
  ],
};
export default def;
