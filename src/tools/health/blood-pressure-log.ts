import type { LogRecord } from "../../core/types";
import { mean, within } from "../../studios/kit/log";
import { logTool, n } from "../_lib/log";

/** The 2017 ACC/AHA adult categories, highest first. */
export function bpFlag(r: LogRecord) {
  const [sys, dia] = [n(r, "sys"), n(r, "dia")];
  if (sys >= 180 || dia >= 120) return "Very high: get medical help if you feel unwell";
  if (sys >= 140 || dia >= 90) return "High (stage 2)";
  if (sys >= 130 || dia >= 80) return "High (stage 1)";
  if (sys >= 120) return "Elevated";
  if (sys < 90 || dia < 60) return "Low";
  return null;
}

const avg = (rs: LogRecord[]) =>
  rs.length
    ? `${Math.round(mean(rs.map((r) => n(r, "sys"))))}/${Math.round(mean(rs.map((r) => n(r, "dia"))))} (${rs.length})`
    : "—";

const def = logTool({
  id: "blood-pressure-log",
  name: "Blood Pressure Log",
  category: "Health",
  keywords: ["blood pressure log", "bp tracker", "hypertension diary", "systolic diastolic", "bp chart", "pulse log"],
  about:
    "Log blood pressure and pulse readings, see them charted with 7- and 30-day averages, and spot readings above the usual ranges. Export CSV for your doctor.",
  log: {
    noun: "reading",
    note: "Kept on this device only. The ranges are the American Heart Association's adult categories: a guide, not a diagnosis.",
    fields: [
      {
        key: "sys",
        label: "Systolic (top)",
        type: "number",
        unit: "mmHg",
        min: 50,
        max: 260,
        required: true,
        placeholder: "120",
      },
      {
        key: "dia",
        label: "Diastolic (bottom)",
        type: "number",
        unit: "mmHg",
        min: 30,
        max: 160,
        required: true,
        placeholder: "80",
      },
      { key: "pulse", label: "Pulse", type: "number", unit: "bpm", min: 25, max: 230 },
      {
        key: "arm",
        label: "Arm",
        type: "select",
        choices: [
          ["left", "Left"],
          ["right", "Right"],
        ],
      },
      { key: "note", label: "Note", type: "text" },
    ],
    chart: { keys: ["sys", "dia"], unit: "mmHg" },
    line: (r) => `${n(r, "sys")}/${n(r, "dia")} mmHg${n(r, "pulse") ? ` · pulse ${n(r, "pulse")}` : ""}`,
    flag: bpFlag,
    summary: (recs, now) => [
      ["Average, 7 days", avg(within(recs, now, 7))],
      ["Average, 30 days", avg(within(recs, now, 30))],
    ],
  },
});
export default def;
