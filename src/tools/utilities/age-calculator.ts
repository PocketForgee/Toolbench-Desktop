import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { addMonths, DAY, longDate, parseDate, today, weekday, ymd, ymdText } from "../_lib/dates";

type Opt = { born: string; on: string };

const def = calc<Opt>({
  id: "age-calculator",
  name: "Age Calculator",
  category: "Utilities",
  keywords: ["age calculator", "how old am i", "date of birth", "age in days", "next birthday", "exact age"],
  about:
    "Exact age in years, months and days on any date, the day you were born, and days to the next birthday. 29 Feb birthdays count on 28 Feb in other years.",
  options: {
    defaults: { born: "2000-01-01", on: today() },
    fields: [
      { key: "born", label: "Date of birth", type: "date" },
      { key: "on", label: "Age on", type: "date" },
    ],
  },
  async run(_, { born, on }) {
    const b = parseDate(born, "date of birth");
    const t = parseDate(on, "date");
    if (t < b) throw new ToolError("The date is before the date of birth.");
    const age = ymd(b, t);
    const days = Math.round((t - b) / DAY);
    let next = addMonths(b, (age.y + 1) * 12);
    if (age.m === 0 && age.d === 0) next = t;
    const until = Math.round((next - t) / DAY);
    return {
      primary: { label: "old", value: ymdText(age) },
      rows: [
        ["Born on a", weekday(b)],
        ["Total days", days.toLocaleString("en-US")],
        ["Total weeks", Math.floor(days / 7).toLocaleString("en-US")],
        ["Next birthday", until === 0 ? "today" : `${longDate(next)}, in ${until} day${until === 1 ? "" : "s"}`],
      ],
    };
  },
  examples: [
    {
      name: "born 1990-05-20, on 2026-12-12",
      input: null,
      opts: { born: "1990-05-20", on: "2026-12-12" },
      expect: (o) => o.primary.value === "36 years, 6 months, 22 days" && row(o, "Born on a") === "Sunday",
    },
    {
      name: "birthday today",
      input: null,
      opts: { born: "2000-12-12", on: "2026-12-12" },
      expect: (o) => o.primary.value === "26 years" && row(o, "Next birthday") === "today",
    },
    {
      name: "edge: 29 Feb birthday in a common year",
      input: null,
      opts: { born: "2004-02-29", on: "2026-02-28" },
      expect: (o) => o.primary.value === "22 years",
    },
    {
      name: "invalid: born in the future",
      input: null,
      opts: { born: "2030-01-01", on: "2026-01-01" },
      error: "before the date of birth",
    },
  ],
});
export default def;
