// Shared by the health tools: body measurements in either unit system, and the estimate line every result carries.
import { ToolError, type OptionField } from "../../core/types";

export const est = (formula: string) => `${formula}. This is an estimate, not medical advice.`;

export type Body = { unit: string; kg: number; lb: number; cm: number; ft: number; inch: number };
export const BODY_DEFAULTS: Body = { unit: "metric", kg: 70, lb: 154, cm: 175, ft: 5, inch: 9 };
const metric = (o: Record<string, unknown>) => o.unit !== "imperial";
export const UNIT_FIELD: OptionField = {
  key: "unit",
  label: "Units",
  type: "segmented",
  choices: [
    ["metric", "kg, cm"],
    ["imperial", "lb, ft"],
  ],
};
export const WEIGHT_FIELDS: OptionField[] = [
  { key: "kg", label: "Weight", type: "number", min: 1, max: 500, step: 0.1, unit: "kg", when: metric },
  { key: "lb", label: "Weight", type: "number", min: 2, max: 1100, step: 0.1, unit: "lb", when: (o) => !metric(o) },
];
export const HEIGHT_FIELDS: OptionField[] = [
  { key: "cm", label: "Height", type: "number", min: 50, max: 272, step: 0.5, unit: "cm", when: metric },
  { key: "ft", label: "Height", type: "number", min: 1, max: 8, step: 1, unit: "ft", when: (o) => !metric(o) },
  { key: "inch", label: "and", type: "number", min: 0, max: 11.9, step: 0.5, unit: "in", when: (o) => !metric(o) },
];

const num = (v: unknown, what: string, lo: number, hi: number) => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi)
    throw new ToolError(`${what} must be from ${lo} to ${hi}.`);
  return v;
};
export const LB = 0.45359237;
export const kgOf = (o: Partial<Body>) =>
  o.unit === "imperial" ? num(o.lb, "Weight", 2, 1100) * LB : num(o.kg, "Weight", 1, 500);
export const cmOf = (o: Partial<Body>) =>
  o.unit === "imperial"
    ? (num(o.ft, "Feet", 1, 8) * 12 + num(o.inch ?? 0, "Inches", 0, 11.9)) * 2.54
    : num(o.cm, "Height", 50, 272);
/** Weight back in the person's own unit. */
export const showKg = (kg: number, unit: unknown, digits = 1) =>
  unit === "imperial" ? `${(kg / LB).toFixed(digits)} lb` : `${kg.toFixed(digits)} kg`;
export { num };
