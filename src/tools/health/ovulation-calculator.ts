import { calc, row } from "../_lib/calc";
import { DAY, iso, longDate, parseDate } from "../_lib/dates";
import { est, num } from "../_lib/health";

type Opt = { lmp: string; cycle: number; luteal: number };

// Ovulation ≈ next period − luteal phase (14 days typical); the fertile window is the 5 days before ovulation and the
// day of it (Wilcox, NEJM 1995). Cross-checks: period 1 Jan 2026, 28-day cycle → ovulation 15 Jan, fertile 10–15 Jan,
// next period 29 Jan; 32-day cycle → ovulation 19 Jan.
const def = calc<Opt>({
  id: "ovulation-calculator",
  name: "Ovulation Calculator",
  category: "Health",
  keywords: ["ovulation", "fertile window", "fertile days", "ovulation date", "cycle calculator", "trying to conceive"],
  about:
    "Your likely ovulation day and fertile window from your last period and cycle length, for the next three cycles.",
  options: {
    defaults: { lmp: "2026-01-01", cycle: 28, luteal: 14 },
    fields: [
      { key: "lmp", label: "First day of last period", type: "date" },
      { key: "cycle", label: "Cycle length", type: "number", min: 20, max: 45, step: 1, unit: "days" },
      { key: "luteal", label: "Luteal phase", type: "number", min: 9, max: 18, step: 1, unit: "days" },
    ],
  },
  async run(_, o) {
    const start = parseDate(o.lmp, "period date");
    const c = num(o.cycle, "Cycle length", 20, 45);
    const lut = num(o.luteal, "Luteal phase", 9, 18);
    const cycles = [0, 1, 2].map((k) => {
      const next = start + (k + 1) * c * DAY;
      const ov = next - lut * DAY;
      return { ov, from: ov - 5 * DAY, next };
    });
    const f = cycles[0]!;
    return {
      primary: { label: "likely ovulation", value: longDate(f.ov) },
      rows: [
        ["Fertile window", `${iso(f.from)} to ${iso(f.ov)}`],
        ["Next period", iso(f.next)],
      ],
      table: {
        caption: "Next three cycles",
        head: ["Fertile from", "Ovulation", "Next period"],
        rows: cycles.map((x) => [iso(x.from), iso(x.ov), iso(x.next)]),
      },
      note: est(
        "Next period − luteal phase; the fertile window is the 5 days before and the day of ovulation. Cycles vary: don't rely on this for contraception",
      ),
    };
  },
  examples: [
    {
      name: "28-day cycle from 1 Jan 2026",
      input: null,
      expect: (o) => row(o, "Fertile window") === "2026-01-10 to 2026-01-15" && row(o, "Next period") === "2026-01-29",
    },
    { name: "32-day cycle", input: null, opts: { cycle: 32 }, expect: (o) => o.table!.rows[0]![1] === "2026-01-19" },
    { name: "edge: third cycle", input: null, expect: (o) => o.table!.rows[2]![2] === "2026-03-26" },
    { name: "invalid: 60-day cycle", input: null, opts: { cycle: 60 }, error: "Cycle length" },
  ],
});
export default def;
