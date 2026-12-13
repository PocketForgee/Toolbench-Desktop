import { ToolError } from "../../core/types";
import { imageTool } from "../_lib/imagetool";

type Opt = { mode: "shift" | "set"; days: number; hours: number; minutes: number; date: string; step: number };

/** "2026-12-13 10:30" (or with seconds, or EXIF's colons) as EXIF's "2026:12:13 10:30:00". */
export function exifDate(s: string): string {
  const m = /^(\d{4})[-:/.](\d{1,2})[-:/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s.trim());
  if (!m) throw new ToolError("Write the date like 2026-12-13 10:30.");
  const p = (v: string | undefined) => String(Number(v ?? 0)).padStart(2, "0");
  return `${m[1]}:${p(m[2])}:${p(m[3])} ${p(m[4])}:${p(m[5])}:${p(m[6])}`;
}

export default imageTool<Opt>({
  id: "batch-exif-date-editor",
  name: "Batch EXIF Date Editor",
  keywords: ["change photo date", "fix camera date", "shift exif time", "edit date taken"],
  about:
    "Fix the date your photos were taken: move every date by the same amount (a camera on the wrong time zone, or a year off), or set one date and space the photos a few minutes apart. Only the date text changes; the picture is not re-saved, so nothing is lost. Works on JPEG and TIFF.",
  suffix: "-redated",
  file: {
    accept: ["image/jpeg", "image/tiff"],
    exts: ["jpg", "jpeg", "tif", "tiff"],
    reject: "Only JPEG and TIFF photos keep camera dates this tool can change.",
    hint: "JPEG or TIFF photos from a camera or phone.",
  },
  options: {
    defaults: { mode: "shift", days: 0, hours: -1, minutes: 0, date: "2026-12-13 10:00", step: 1 },
    fields: [
      {
        key: "mode",
        label: "Change",
        type: "segmented",
        choices: [
          ["shift", "Move by"],
          ["set", "Set to"],
        ],
      },
      { key: "days", label: "Days", type: "number", min: -36500, max: 36500, when: (o) => o.mode === "shift" },
      { key: "hours", label: "Hours", type: "number", min: -1000, max: 1000, when: (o) => o.mode === "shift" },
      { key: "minutes", label: "Minutes", type: "number", min: -10000, max: 10000, when: (o) => o.mode === "shift" },
      {
        key: "date",
        label: "Date and time",
        type: "text",
        placeholder: "2026-12-13 10:00",
        when: (o) => o.mode === "set",
      },
      {
        key: "step",
        label: "Then each next photo later by",
        type: "number",
        min: 0,
        max: 1440,
        unit: "min",
        when: (o) => o.mode === "set",
      },
    ],
  },
  job: {
    tool: "exif-dates",
    opts: (o) =>
      o.mode === "set"
        ? { set: exifDate(o.date), step: Math.round((Number(o.step) || 0) * 60) }
        : {
            seconds: Math.round(
              ((Number(o.days) || 0) * 24 * 60 + (Number(o.hours) || 0) * 60 + (Number(o.minutes) || 0)) * 60,
            ),
          },
  },
  checks: [
    "every date moves by the same amount, across a leap day (engine test shifts_across_a_leap_day_and_sets_exactly)",
    "edge: the file keeps its exact size; only the date text changes (engine test)",
    "invalid: a PNG or a photo without EXIF is skipped with a clear message (engine test)",
  ],
});
