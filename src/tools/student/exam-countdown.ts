import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { DAY, longDate, parseDate, today } from "../_lib/dates";

type Opt = { exams: string; from: string };

// Days left counts whole days from today (today itself not included). Check: from 1 Feb 2027, Maths on 2 Mar → 29
// days; English on 15 Feb → 14; the next exam is English.
const def = calc<Opt>({
  id: "exam-countdown",
  name: "Exam Countdown",
  category: "Student",
  keywords: [
    "exam countdown",
    "days until exam",
    "exam timetable",
    "board exam countdown",
    "study days left",
    "exam dates",
  ],
  about: "Days left until each of your exams, soonest first, with the gaps between them so you can plan revision.",
  options: {
    defaults: {
      exams: "Maths, 2027-03-02\nPhysics, 2027-03-06\nEnglish, 2027-02-15\nChemistry, 2027-03-10",
      from: today(),
    },
    fields: [
      { key: "exams", label: "Exams: subject, date", type: "text", multiline: true },
      { key: "from", label: "Count from", type: "date" },
    ],
  },
  async run(_, o) {
    const from = parseDate(o.from, "start date");
    const list = String(o.exams ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const i = l.lastIndexOf(",");
        if (i < 1) throw new ToolError(`Write each exam as "subject, date" ("${l.slice(0, 30)}").`);
        return { name: l.slice(0, i).trim(), at: parseDate(l.slice(i + 1).trim(), `date of ${l.slice(0, i).trim()}`) };
      })
      .sort((a, b) => a.at - b.at);
    if (!list.length) throw new ToolError("Add an exam.");
    if (list.length > 60) throw new ToolError("Up to 60 exams.");
    const ahead = list.filter((e) => e.at >= from);
    const next = ahead[0];
    return {
      primary: next
        ? { label: `days until ${next.name}`, value: String(Math.round((next.at - from) / DAY)) }
        : { label: "exams", value: "All done" },
      rows: [
        ["Exams left", String(ahead.length)],
        ...(ahead.length
          ? ([["Last exam", `${ahead.at(-1)!.name}, ${longDate(ahead.at(-1)!.at)}`]] as [string, string][])
          : []),
      ],
      table: {
        caption: "Timetable",
        head: ["Exam", "Date", "Days left", "Gap before it"],
        rows: list.map((e, i) => [
          e.name,
          longDate(e.at),
          e.at < from ? "done" : String(Math.round((e.at - from) / DAY)),
          i ? `${Math.round((e.at - list[i - 1]!.at) / DAY)} days` : "—",
        ]),
      },
    };
  },
  examples: [
    {
      name: "four exams",
      input: null,
      opts: { from: "2027-02-01" },
      expect: (o) =>
        o.primary.label === "days until English" &&
        o.primary.value === "14" &&
        o.table!.rows[1]![2] === "29" &&
        o.table!.rows[1]![3] === "15 days",
    },
    {
      name: "some already done",
      input: null,
      opts: { from: "2027-03-03" },
      expect: (o) => row(o, "Exams left") === "2" && o.table!.rows[0]![2] === "done",
    },
    {
      name: "edge: all past",
      input: null,
      opts: { from: "2027-04-01" },
      expect: (o) => o.primary.value === "All done",
    },
    { name: "invalid: no date", input: null, opts: { exams: "Maths" }, error: "subject, date" },
  ],
});
export default def;
