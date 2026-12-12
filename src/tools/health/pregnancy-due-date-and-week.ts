import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { DAY, iso, longDate, parseDate, today } from "../_lib/dates";
import { est, num } from "../_lib/health";

type Opt = { from: string; date: string; cycle: number; on: string };

const FROM: Record<string, [string, number]> = {
  lmp: ["First day of last period", 280],
  conception: ["Conception date", 266],
  ivf3: ["IVF day-3 embryo transfer", 263],
  ivf5: ["IVF day-5 embryo transfer", 261],
};

// Naegele's rule: due date = first day of the last period + 280 days, + (cycle − 28) for longer or shorter cycles
// (ACOG). Conception + 266; IVF transfer + 263 (day 3) or + 261 (day 5). Weeks are counted from the period date.
// Cross-checks: LMP 1 Jan 2026 → due 8 Oct 2026; on 15 Mar 2026 → 10 weeks 3 days, first trimester; a 35-day cycle →
// 15 Oct 2026.
const def = calc<Opt>({
  id: "pregnancy-due-date-and-week",
  name: "Pregnancy Due Date & Week",
  category: "Health",
  keywords: ["due date", "pregnancy calculator", "how many weeks pregnant", "naegele", "edd", "trimester"],
  about:
    "Your due date from the last period, conception or IVF transfer, and how many weeks pregnant you are on any day, with the trimester.",
  options: {
    defaults: { from: "lmp", date: "2026-01-01", cycle: 28, on: today() },
    fields: [
      { key: "from", label: "I know the", type: "select", choices: Object.entries(FROM).map(([k, v]) => [k, v[0]]) },
      { key: "date", label: "Date", type: "date" },
      {
        key: "cycle",
        label: "Usual cycle length",
        type: "number",
        min: 20,
        max: 45,
        step: 1,
        unit: "days",
        when: (o) => o.from === "lmp",
      },
      { key: "on", label: "Weeks pregnant on", type: "date" },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(FROM, o.from)) throw new ToolError("Pick which date you know.");
    const t = parseDate(o.date, "date");
    const adj = o.from === "lmp" ? num(o.cycle, "Cycle length", 20, 45) - 28 : 0;
    const due = t + (FROM[o.from]![1] + adj) * DAY;
    const lmp = due - 280 * DAY;
    const on = parseDate(o.on, "date to check");
    const days = Math.round((on - lmp) / DAY);
    const rows: [string, string][] = [["Due date", iso(due)]];
    if (days < 0) rows.push(["On that day", "before this pregnancy"]);
    else if (days > 300) rows.push(["On that day", "past the due date by more than 2 weeks"]);
    else {
      rows.push(["Pregnant", `${Math.floor(days / 7)} weeks ${days % 7} days`]);
      rows.push(["Trimester", days < 98 ? "first" : days < 196 ? "second" : "third"]);
      rows.push(["Days to go", String(Math.max(0, Math.round((due - on) / DAY)))]);
    }
    return {
      primary: { label: "due date", value: longDate(due) },
      rows,
      note: est(
        "Naegele's rule (280 days from the last period, adjusted for cycle length); only about 1 in 20 babies arrive on the day, and an early scan date is more accurate",
      ),
    };
  },
  examples: [
    {
      name: "period 1 Jan 2026, on 15 Mar",
      input: null,
      opts: { on: "2026-03-15" },
      expect: (o) =>
        row(o, "Due date") === "2026-10-08" &&
        row(o, "Pregnant") === "10 weeks 3 days" &&
        row(o, "Trimester") === "first",
    },
    {
      name: "35-day cycle",
      input: null,
      opts: { cycle: 35, on: "2026-03-15" },
      expect: (o) => row(o, "Due date") === "2026-10-15",
    },
    {
      name: "edge: from a day-5 transfer",
      input: null,
      opts: { from: "ivf5", date: "2026-01-20", on: "2026-01-20" },
      expect: (o) => row(o, "Due date") === "2026-10-08" && row(o, "Pregnant") === "2 weeks 5 days",
    },
    { name: "invalid: date text", input: null, opts: { date: "soon" }, error: "date" },
  ],
});
export default def;
