import { ToolError } from "../../core/types";
import { calc, num } from "../_lib/calc";

type Opt = { find: string; p: number; pu: string; v: number; vu: string; n: number; t: number; tu: string };

const R = 8.314462618; // J/(mol·K)
const PU: Record<string, number> = { atm: 101325, kPa: 1000, Pa: 1, bar: 100000, mmHg: 133.322387, psi: 6894.757293 };
const VU: Record<string, number> = { L: 1e-3, mL: 1e-6, "m³": 1 };
const toK = (t: number, u: string) => (u === "°C" ? t + 273.15 : u === "°F" ? ((t - 32) * 5) / 9 + 273.15 : t);
const fromK = (k: number, u: string) => (u === "°C" ? k - 273.15 : u === "°F" ? ((k - 273.15) * 9) / 5 + 32 : k);

// PV = nRT in SI, converted at the edges. Checks: 1 mol at 0 °C and 1 atm → 22.41 L; 2 mol in 10 L at 25 °C → 4.89 atm.
const def = calc<Opt>({
  id: "ideal-gas-law-calculator",
  name: "Ideal Gas Law Calculator",
  category: "Student",
  keywords: ["ideal gas law", "pv nrt", "gas pressure calculator", "moles of gas", "gas volume", "gas temperature"],
  about:
    "Solve PV = nRT for pressure, volume, moles or temperature, in atm, kPa, bar, mmHg or psi; litres or m³; kelvin, °C or °F.",
  options: {
    defaults: { find: "v", p: 1, pu: "atm", v: 22.4, vu: "L", n: 1, t: 0, tu: "°C" },
    fields: [
      {
        key: "find",
        label: "Find",
        type: "segmented",
        choices: [
          ["p", "Pressure"],
          ["v", "Volume"],
          ["n", "Moles"],
          ["t", "Temperature"],
        ],
      },
      { key: "p", label: "Pressure", type: "number", min: 0, max: 1e9, when: (o) => o.find !== "p" },
      { key: "pu", label: "Pressure in", type: "select", choices: Object.keys(PU).map((k) => [k, k]) },
      { key: "v", label: "Volume", type: "number", min: 0, max: 1e9, when: (o) => o.find !== "v" },
      { key: "vu", label: "Volume in", type: "select", choices: Object.keys(VU).map((k) => [k, k]) },
      { key: "n", label: "Moles", type: "number", min: 0, max: 1e9, when: (o) => o.find !== "n" },
      { key: "t", label: "Temperature", type: "number", min: -500, max: 1e6, when: (o) => o.find !== "t" },
      {
        key: "tu",
        label: "Temperature in",
        type: "segmented",
        choices: [
          ["K", "K"],
          ["°C", "°C"],
          ["°F", "°F"],
        ],
      },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(PU, o.pu) || !Object.hasOwn(VU, o.vu) || !["K", "°C", "°F"].includes(o.tu))
      throw new ToolError("Pick the units.");
    const P = num(o.p, "Pressure", 0, 1e9) * PU[o.pu]!;
    const V = num(o.v, "Volume", 0, 1e9) * VU[o.vu]!;
    const n = num(o.n, "Moles", 0, 1e9);
    const T = toK(num(o.t, "Temperature", -500, 1e6), o.tu);
    const need = (x: number, what: string) => {
      if (!(x > 0)) throw new ToolError(`${what} must be above 0${what === "Temperature" ? " K" : ""}.`);
    };
    if (!["p", "v", "n", "t"].includes(o.find)) throw new ToolError("Pick what to find.");
    if (o.find !== "p") need(P, "Pressure");
    if (o.find !== "v") need(V, "Volume");
    if (o.find !== "n") need(n, "Moles");
    if (o.find !== "t") need(T, "Temperature");
    const out: [string, string] =
      o.find === "p"
        ? ["pressure", `${+((n * R * T) / V / PU[o.pu]!).toPrecision(4)} ${o.pu}`]
        : o.find === "v"
          ? ["volume", `${+((n * R * T) / P / VU[o.vu]!).toPrecision(4)} ${o.vu}`]
          : o.find === "n"
            ? ["moles", `${+((P * V) / (R * T)).toPrecision(4)} mol`]
            : ["temperature", `${+fromK((P * V) / (n * R), o.tu).toPrecision(4)} ${o.tu}`];
    return {
      primary: { label: out[0], value: out[1] },
      rows: [["R", "8.314 J/(mol·K) = 0.08206 L·atm/(mol·K)"]],
      note: "Real gases stray from this at high pressure and low temperature.",
    };
  },
  examples: [
    { name: "molar volume at STP", input: null, expect: (o) => o.primary.value === "22.41 L" },
    {
      name: "pressure of 2 mol in 10 L at 25 °C",
      input: null,
      opts: { find: "p", n: 2, v: 10, t: 25 },
      expect: (o) => o.primary.value === "4.893 atm",
    },
    {
      name: "edge: temperature in °F",
      input: null,
      opts: { find: "t", tu: "°F", v: 22.414, p: 1, n: 1 },
      expect: (o) => o.primary.value === "32 °F",
    },
    { name: "invalid: absolute zero", input: null, opts: { t: -273.15 }, error: "above 0 K" },
  ],
});
export default def;
