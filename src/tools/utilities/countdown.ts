import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { clockIn, DAY, longDate, parseDate, zonedToUtc } from "../_lib/dates";
import { parseMoment } from "../_lib/time";

type Opt = { title: string; date: string; time: string; zone: string; from: string };

// Time left to a date and time in a chosen zone; weekdays exclude Saturdays and Sundays. Check: from
// 2026-12-12T00:00Z to 1 Jan 2027 00:00 UTC → 20 days, 480 hours, 14 weekdays.
const def = calc<Opt>({
  id: "countdown",
  name: "Countdown",
  category: "Utilities",
  keywords: ["countdown", "days until", "how many days until", "countdown to date", "time left", "event countdown"],
  about: "How long until a date: days, hours and minutes, weeks, and working days left, in the time zone of the event.",
  options: {
    defaults: {
      title: "New Year",
      date: `${new Date().getFullYear() + 1}-01-01`,
      time: "00:00",
      zone: "Asia/Kolkata",
      from: "",
    },
    fields: [
      { key: "title", label: "Event", type: "text" },
      { key: "date", label: "Date", type: "date" },
      { key: "time", label: "Time", type: "time" },
      { key: "zone", label: "Time zone of the event", type: "text", placeholder: "Asia/Kolkata, UTC" },
      { key: "from", label: "Count from (empty = now)", type: "text", placeholder: "2026-12-12T09:00:00Z" },
    ],
  },
  async run(_, o) {
    const at = zonedToUtc(parseDate(o.date), clockIn(o.time), String(o.zone ?? "").trim() || "UTC");
    const now = String(o.from ?? "").trim() ? parseMoment(String(o.from)).ms : Date.now();
    const left = at - now;
    const name = String(o.title ?? "").trim() || "it";
    if (left <= 0) {
      const ago = Math.floor(-left / DAY);
      return {
        primary: { label: name, value: ago ? `${ago} day${ago === 1 ? "" : "s"} ago` : "Today, already started" },
        rows: [["Was on", longDate(parseDate(o.date))]],
      };
    }
    if (left > 100 * 365 * DAY) throw new ToolError("Pick a date within 100 years.");
    const d = Math.floor(left / DAY);
    const h = Math.floor((left % DAY) / 3600000);
    const m = Math.floor((left % 3600000) / 60000);
    let work = 0;
    const startDay = Math.floor(now / DAY) + 1;
    const endDay = Math.floor(at / DAY);
    // Day 0 of Unix time was a Thursday, so (x + 4) % 7 is 0 on Sundays.
    for (let x = startDay; x < endDay; x++) if ((x + 4) % 7 !== 0 && (x + 4) % 7 !== 6) work++;
    return {
      primary: { label: `until ${name}`, value: `${d} d ${h} h ${m} min` },
      rows: [
        ["Date", longDate(parseDate(o.date))],
        ["Days", d.toLocaleString("en-US")],
        ["Weeks", `${Math.floor(d / 7)} weeks ${d % 7} days`],
        ["Hours", Math.floor(left / 3600000).toLocaleString("en-US")],
        ["Weekdays in between", work.toLocaleString("en-US")],
      ],
    };
  },
  examples: [
    {
      name: "to New Year 2027 in UTC",
      input: null,
      opts: { date: "2027-01-01", zone: "UTC", from: "2026-12-12T00:00:00Z" },
      expect: (o) =>
        o.primary.value === "20 d 0 h 0 min" && row(o, "Hours") === "480" && row(o, "Weekdays in between") === "14",
    },
    {
      name: "in Kolkata the new year comes 5½ hours sooner",
      input: null,
      opts: { date: "2027-01-01", from: "2026-12-12T00:00:00Z" },
      expect: (o) => o.primary.value === "19 d 18 h 30 min",
    },
    {
      name: "edge: already past",
      input: null,
      opts: { date: "2026-12-01", zone: "UTC", from: "2026-12-12T00:00:00Z" },
      expect: (o) => o.primary.value === "11 days ago",
    },
    { name: "invalid: bad time", input: null, opts: { time: "25:00", from: "2026-12-12" }, error: "HH:MM" },
  ],
});
export default def;
