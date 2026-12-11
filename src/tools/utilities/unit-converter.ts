import { ToolError, type ToolDef } from "../../core/types";
import type { ConvertInput } from "../../templates/Converter";
import { convert, UNITS } from "../_lib/units";

const def: ToolDef<ConvertInput, number> = {
  id: "unit-converter",
  name: "Unit Converter",
  category: "Utilities",
  template: "converter",
  keywords: ["convert", "units", "length", "weight", "temperature", "volume", "area", "speed", "metric", "imperial"],
  io: { in: "number", out: "number" },
  platforms: ["windows", "android"],
  about: "Length, weight, temperature, volume, area, speed, time and data.",
  converter: {
    groups: Object.fromEntries(
      Object.entries(UNITS).map(([k, g]) => [
        k,
        { label: g.label, units: Object.entries(g.units).map(([u, [l]]) => [u, l]) },
      ]),
    ),
  },
  async run({ group, value, from, to }) {
    if (!Number.isFinite(value)) throw new ToolError("Enter a number, like 12.5.");
    const r = convert(group, value, from, to);
    if (r == null) throw new ToolError("Pick units from the same measure.");
    if (group === "temperature" && convert(group, value, from, "K")! < 0)
      throw new ToolError("That is colder than absolute zero.");
    return r;
  },
  examples: [
    { name: "1 mile is 1.609344 km", input: { group: "length", value: 1, from: "mi", to: "km" }, expect: 1.609344 },
    { name: "100 °C is 212 °F", input: { group: "temperature", value: 100, from: "C", to: "F" }, expect: 212 },
    { name: "edge: zero", input: { group: "mass", value: 0, from: "kg", to: "lb" }, expect: 0 },
    {
      name: "edge: negative temperature",
      input: { group: "temperature", value: -40, from: "F", to: "C" },
      expect: -40,
    },
    {
      name: "invalid: below absolute zero",
      input: { group: "temperature", value: -500, from: "C", to: "K" },
      error: "absolute zero",
    },
    {
      name: "invalid: not a number",
      input: { group: "length", value: NaN, from: "m", to: "ft" },
      error: "Enter a number",
    },
  ],
};
export default def;
