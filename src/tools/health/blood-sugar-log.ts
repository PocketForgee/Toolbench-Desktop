import { fmtSig } from "../../core/format";
import type { LogRecord } from "../../core/types";
import { mean, within } from "../../studios/kit/log";
import { logTool, n, s } from "../_lib/log";

const MMOL = 18.016; // mg/dL per mmol/L of glucose

/** ADA thresholds, on the mg/dL value worked out when saving. */
export function sugarFlag(r: LogRecord) {
  const v = n(r, "mgdl");
  if (!v) return null;
  if (v < 54) return "Very low";
  if (v < 70) return "Low";
  const when = s(r, "when");
  if (when === "fasting" && v >= 126) return "High for fasting";
  if (when === "fasting" && v >= 100) return "Above the fasting range";
  if (when === "after" && v >= 180) return "High after a meal";
  if (v >= 250) return "Very high";
  return null;
}

const avg = (rs: LogRecord[]) => {
  const v = rs.map((r) => n(r, "mgdl")).filter((x) => x > 0);
  return v.length ? `${Math.round(mean(v))} mg/dL · ${fmtSig(mean(v) / MMOL, 3)} mmol/L` : "—";
};

const def = logTool({
  id: "blood-sugar-log",
  name: "Blood Sugar Log",
  category: "Health",
  keywords: [
    "blood sugar log",
    "glucose log",
    "diabetes diary",
    "sugar level tracker",
    "mg/dl mmol/l",
    "fasting sugar",
  ],
  about:
    "Log glucose readings in mg/dL or mmol/L with the time of day, see a chart and averages in both units, and spot lows and highs. Export CSV for your doctor.",
  log: {
    noun: "reading",
    note: "Kept on this device only. The ranges are the American Diabetes Association's general targets; follow the ones your doctor gave you.",
    fields: [
      { key: "value", label: "Glucose", type: "number", min: 0.5, max: 900, required: true, placeholder: "105" },
      {
        key: "unit",
        label: "Unit",
        type: "select",
        required: true,
        choices: [
          ["mgdl", "mg/dL"],
          ["mmol", "mmol/L"],
        ],
      },
      {
        key: "when",
        label: "When",
        type: "select",
        choices: [
          ["fasting", "Fasting"],
          ["before", "Before a meal"],
          ["after", "2 h after a meal"],
          ["bedtime", "Bedtime"],
          ["random", "Other"],
        ],
      },
      { key: "note", label: "Note", type: "text" },
    ],
    derive: (d) => ({
      ...d,
      mgdl: Math.round((d.unit === "mmol" ? Number(d.value) * MMOL : Number(d.value)) * 10) / 10,
    }),
    chart: { keys: ["mgdl"], unit: "mg/dL" },
    line: (r) =>
      `${n(r, "value")} ${s(r, "unit") === "mmol" ? "mmol/L" : "mg/dL"}${s(r, "when") ? ` · ${s(r, "when")}` : ""}`,
    flag: sugarFlag,
    summary: (recs, now) => [
      ["Average, 7 days", avg(within(recs, now, 7))],
      ["Average, 30 days", avg(within(recs, now, 30))],
      [
        "Low readings, 30 days",
        String(within(recs, now, 30).filter((r) => n(r, "mgdl") > 0 && n(r, "mgdl") < 70).length),
      ],
    ],
  },
});
export default def;
