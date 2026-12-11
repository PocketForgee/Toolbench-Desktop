// Unit factor table: value in the group's base unit = value × factor.
// Factors are exact SI / international definitions (NIST SP 811, BIPM SI Brochure 9th ed.).
// Temperature is affine and handled separately.

export type UnitGroup = { label: string; base: string; units: Record<string, [label: string, factor: number]> };

export const UNITS: Record<string, UnitGroup> = {
  length: {
    label: "Length",
    base: "m",
    units: {
      mm: ["Millimetres", 0.001],
      cm: ["Centimetres", 0.01],
      m: ["Metres", 1],
      km: ["Kilometres", 1000],
      in: ["Inches", 0.0254],
      ft: ["Feet", 0.3048],
      yd: ["Yards", 0.9144],
      mi: ["Miles", 1609.344],
      nmi: ["Nautical miles", 1852],
    },
  },
  mass: {
    label: "Weight",
    base: "kg",
    units: {
      mg: ["Milligrams", 1e-6],
      g: ["Grams", 0.001],
      kg: ["Kilograms", 1],
      t: ["Tonnes", 1000],
      oz: ["Ounces", 0.028349523125],
      lb: ["Pounds", 0.45359237],
      st: ["Stones", 6.35029318],
    },
  },
  temperature: {
    label: "Temperature",
    base: "C",
    units: { C: ["Celsius", 1], F: ["Fahrenheit", 1], K: ["Kelvin", 1] },
  },
  volume: {
    label: "Volume",
    base: "l",
    units: {
      ml: ["Millilitres", 0.001],
      l: ["Litres", 1],
      m3: ["Cubic metres", 1000],
      tsp: ["Teaspoons (US)", 0.00492892159375],
      tbsp: ["Tablespoons (US)", 0.01478676478125],
      cup: ["Cups (US)", 0.2365882365],
      floz: ["Fluid ounces (US)", 0.0295735295625],
      gal: ["Gallons (US)", 3.785411784],
      ukgal: ["Gallons (UK)", 4.54609],
    },
  },
  area: {
    label: "Area",
    base: "m2",
    units: {
      cm2: ["Square centimetres", 0.0001],
      m2: ["Square metres", 1],
      ha: ["Hectares", 10000],
      km2: ["Square kilometres", 1e6],
      ft2: ["Square feet", 0.09290304],
      yd2: ["Square yards", 0.83612736],
      ac: ["Acres", 4046.8564224],
      mi2: ["Square miles", 2589988.110336],
    },
  },
  speed: {
    label: "Speed",
    base: "mps",
    units: {
      mps: ["Metres a second", 1],
      kmh: ["Kilometres an hour", 1 / 3.6],
      mph: ["Miles an hour", 0.44704],
      kn: ["Knots", 1852 / 3600],
      fps: ["Feet a second", 0.3048],
    },
  },
  time: {
    label: "Time",
    base: "s",
    units: {
      ms: ["Milliseconds", 0.001],
      s: ["Seconds", 1],
      min: ["Minutes", 60],
      h: ["Hours", 3600],
      d: ["Days", 86400],
      wk: ["Weeks", 604800],
      yr: ["Years (365 days)", 31536000],
    },
  },
  data: {
    label: "Data",
    base: "B",
    units: {
      b: ["Bits", 0.125],
      B: ["Bytes", 1],
      KB: ["Kilobytes (1,000)", 1e3],
      MB: ["Megabytes (1,000²)", 1e6],
      GB: ["Gigabytes (1,000³)", 1e9],
      TB: ["Terabytes (1,000⁴)", 1e12],
      KiB: ["Kibibytes (1,024)", 1024],
      MiB: ["Mebibytes (1,024²)", 1048576],
      GiB: ["Gibibytes (1,024³)", 1073741824],
    },
  },
};

const toC: Record<string, (v: number) => number> = { C: (v) => v, F: (v) => ((v - 32) * 5) / 9, K: (v) => v - 273.15 };
const fromC: Record<string, (v: number) => number> = { C: (v) => v, F: (v) => (v * 9) / 5 + 32, K: (v) => v + 273.15 };

/** Returns null when a unit is unknown in that group. */
export function convert(group: string, value: number, from: string, to: string): number | null {
  const g = Object.hasOwn(UNITS, group) ? UNITS[group]! : null;
  if (!g || !Object.hasOwn(g.units, from) || !Object.hasOwn(g.units, to)) return null;
  if (group === "temperature") return fromC[to]!(toC[from]!(value));
  return (value * g.units[from]![1]) / g.units[to]![1];
}
