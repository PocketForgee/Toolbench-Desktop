import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { clockIn, DAY, parseDate, today, zoneOffset, zonedToUtc } from "../_lib/dates";

type Opt = { date: string; time: string; from: string; to: string };

const off = (m: number) =>
  `UTC${m < 0 ? "−" : "+"}${String(Math.floor(Math.abs(m) / 60)).padStart(2, "0")}:${String(Math.abs(m) % 60).padStart(2, "0")}`;
const show = (ms: number, tz: string) => {
  const t = new Date(ms + zoneOffset(ms, tz) * 60000);
  return {
    day: Math.floor(t.getTime() / DAY),
    text: t.toISOString().slice(11, 16),
    date: t.toUTCString().slice(0, 11),
  };
};

// Wall clock in one IANA zone → the same instant in others, with the device's zone database (daylight saving
// included). Check: 15 Dec 2026 10:00 in Kolkata → 04:30 London, 23:30 the day before in New York, 13:30 Tokyo.
const def = calc<Opt>({
  id: "time-zone-converter",
  name: "Time Zone Converter",
  category: "Utilities",
  keywords: [
    "time zone converter",
    "convert time zones",
    "ist to est",
    "utc converter",
    "what time is it in",
    "meeting time converter",
  ],
  about: "Convert a date and time from one time zone to several others, with daylight saving worked out for that date.",
  options: {
    defaults: {
      date: today(),
      time: "10:00",
      from: "Asia/Kolkata",
      to: "Europe/London\nAmerica/New_York\nAsia/Tokyo\nUTC",
    },
    fields: [
      { key: "date", label: "Date", type: "date" },
      { key: "time", label: "Time", type: "time" },
      { key: "from", label: "From time zone", type: "text", placeholder: "Asia/Kolkata" },
      { key: "to", label: "To time zones, one a line", type: "text", multiline: true },
    ],
  },
  async run(_, o) {
    const from = String(o.from ?? "").trim() || "UTC";
    const day = parseDate(o.date);
    const at = zonedToUtc(day, clockIn(o.time), from);
    const zones = String(o.to ?? "")
      .split(/\n|,/)
      .map((z) => z.trim())
      .filter(Boolean);
    if (!zones.length) throw new ToolError("Add a time zone to convert to.");
    if (zones.length > 30) throw new ToolError("Up to 30 time zones.");
    const base = show(at, from);
    return {
      primary: { label: `${from}, ${off(zoneOffset(at, from))}`, value: `${base.text}, ${base.date}` },
      rows: zones.map((z) => {
        const s = show(at, z);
        const dd = s.day - base.day;
        return [z, `${s.text}${dd ? ` (${dd > 0 ? "next day" : "day before"})` : ""}, ${off(zoneOffset(at, z))}`] as [
          string,
          string,
        ];
      }),
      note: `The same moment is ${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC.`,
    };
  },
  examples: [
    {
      name: "Kolkata 10:00 in winter",
      input: null,
      opts: { date: "2026-12-15" },
      expect: (o) =>
        row(o, "Europe/London") === "04:30, UTC+00:00" &&
        row(o, "America/New_York") === "23:30 (day before), UTC−05:00" &&
        row(o, "Asia/Tokyo") === "13:30, UTC+09:00",
    },
    {
      name: "summer time",
      input: null,
      opts: { date: "2026-07-15", from: "Europe/London", time: "09:00", to: "America/Los_Angeles" },
      expect: (o) => row(o, "America/Los_Angeles") === "01:00, UTC−07:00",
    },
    {
      name: "edge: half-hour and 45-minute zones",
      input: null,
      opts: { date: "2026-12-15", from: "UTC", time: "00:00", to: "Asia/Kathmandu" },
      expect: (o) => row(o, "Asia/Kathmandu") === "05:45, UTC+05:45",
    },
    { name: "invalid: unknown zone", input: null, opts: { to: "Mars/Olympus" }, error: "isn't a time zone" },
  ],
});
export default def;
