import { ToolError, type ToolDef } from "../../core/types";
import type { ConvertInput } from "../../templates/Converter";

// Gas mark: ¼ = 225 °F, ½ = 250 °F, then 25 °F a mark: mark n = 250 + 25n °F (UK convention, e.g. Delia Smith's and
// the BBC Good Food conversion tables). Fan ovens run hotter: the usual rule is 20 °C lower than a conventional oven.
const fToGas = (f: number) =>
  f >= 275 ? (f - 250) / 25 : f >= 250 ? 0.5 + ((f - 250) / 25) * 0.5 : 0.25 + ((f - 225) / 25) * 0.25;
const gasToF = (g: number) =>
  g >= 1 ? 250 + 25 * g : g >= 0.5 ? 250 + ((g - 0.5) / 0.5) * 25 : 225 + ((g - 0.25) / 0.25) * 25;
const toF: Record<string, (v: number) => number> = {
  C: (v) => (v * 9) / 5 + 32,
  fan: (v) => ((v + 20) * 9) / 5 + 32,
  F: (v) => v,
  gas: gasToF,
};
const fromF: Record<string, (f: number) => number> = {
  C: (f) => ((f - 32) * 5) / 9,
  fan: (f) => ((f - 32) * 5) / 9 - 20,
  F: (f) => f,
  gas: fToGas,
};

const def: ToolDef<ConvertInput, number, Record<string, never>> = {
  id: "oven-temperature-converter-c-f-gas-mark",
  name: "Oven Temperature Converter (°C/°F/Gas Mark)",
  category: "Kitchen",
  template: "converter",
  keywords: [
    "gas mark",
    "oven temperature",
    "180c in f",
    "fan oven conversion",
    "celsius fahrenheit oven",
    "baking temperature",
  ],
  io: { in: "number", out: "number" },
  platforms: ["windows", "android"],
  about: "Converts recipe oven temperatures between °C, fan-oven °C (20° lower), °F and gas marks ¼ to 10.",
  converter: {
    groups: {
      oven: {
        label: "Oven",
        units: [
          ["C", "°C (conventional)"],
          ["fan", "°C (fan oven)"],
          ["F", "°F"],
          ["gas", "Gas mark"],
        ],
      },
    },
  },
  async run({ value, from, to }) {
    if (!Number.isFinite(value)) throw new ToolError("Enter a temperature, like 180.");
    if (!Object.hasOwn(toF, from) || !Object.hasOwn(fromF, to)) throw new ToolError("Pick oven units.");
    const f = toF[from]!(value);
    if (to === "gas" || from === "gas")
      if (f < 225 - 1e-9 || f > 500 + 1e-9)
        throw new ToolError("Gas marks run from ¼ (107 °C, 225 °F) to 10 (260 °C, 500 °F).");
    if (f < 32 || f > 1000) throw new ToolError("That's outside what an oven does.");
    return fromF[to]!(f);
  },
  examples: [
    { name: "gas mark 4 is 350 °F", input: { group: "oven", value: 4, from: "gas", to: "F" }, expect: 350 },
    {
      name: "200 °C conventional is 180 °C in a fan oven",
      input: { group: "oven", value: 200, from: "C", to: "fan" },
      expect: 180,
    },
    { name: "edge: 250 °F is gas mark ½", input: { group: "oven", value: 250, from: "F", to: "gas" }, expect: 0.5 },
    { name: "invalid: gas mark 12", input: { group: "oven", value: 12, from: "gas", to: "C" }, error: "Gas marks run" },
  ],
};
export default def;
