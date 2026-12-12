import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";
import { clockIn, DAY, parseDate, today, zonedToUtc } from "../_lib/dates";

type Opt = {
  title: string;
  date: string;
  time: string;
  minutes: number;
  allDay: boolean;
  zone: string;
  location: string;
  notes: string;
  repeat: string;
  count: number;
  alarm: number;
};

/** RFC 5545 §3.3.11: escape backslash, semicolon, comma and newlines in TEXT. */
const text = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** §3.1: fold lines longer than 75 octets with CRLF + space. */
function fold(line: string) {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}
const stamp = (ms: number) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
const dateOnly = (ms: number) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, "");

// One VEVENT, times converted to UTC from the chosen IANA zone so every calendar app agrees; all-day events use DATE
// values. Check: Team sync, 15 Dec 2026 10:00 in Asia/Kolkata for 30 min → DTSTART:20261215T043000Z,
// DTEND:20261215T050000Z; weekly ×4 → RRULE:FREQ=WEEKLY;COUNT=4.
const def: ToolDef<null, string, Opt> = {
  id: "ics-event-creator",
  name: "ICS Event Creator",
  category: "Productivity",
  template: "generator",
  save: { name: "event.ics", mime: "text/calendar" },
  keywords: ["ics file", "calendar invite", "ical event", "add to calendar", "ics generator", "calendar file"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Make a calendar event file (.ics) that opens in Google Calendar, Outlook and Apple Calendar: time zone, repeats and a reminder included.",
  options: {
    defaults: {
      title: "Team sync",
      date: today(),
      time: "10:00",
      minutes: 30,
      allDay: false,
      zone: "Asia/Kolkata",
      location: "",
      notes: "",
      repeat: "none",
      count: 4,
      alarm: 15,
    },
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "date", label: "Date", type: "date" },
      { key: "allDay", label: "All day", type: "toggle" },
      { key: "time", label: "Starts", type: "time", when: (o) => o.allDay !== true },
      { key: "minutes", label: "Length (minutes, or days if all day)", type: "number", min: 1, max: 100000, step: 5 },
      {
        key: "zone",
        label: "Time zone",
        type: "text",
        placeholder: "Asia/Kolkata, Europe/London, UTC",
        when: (o) => o.allDay !== true,
      },
      { key: "location", label: "Location or link", type: "text" },
      { key: "notes", label: "Notes", type: "text", multiline: true },
      {
        key: "repeat",
        label: "Repeats",
        type: "select",
        choices: [
          ["none", "Never"],
          ["DAILY", "Daily"],
          ["WEEKLY", "Weekly"],
          ["MONTHLY", "Monthly"],
          ["YEARLY", "Yearly"],
        ],
      },
      {
        key: "count",
        label: "Times in all",
        type: "number",
        min: 2,
        max: 999,
        step: 1,
        when: (o) => o.repeat !== "none",
      },
      { key: "alarm", label: "Reminder before (0 = none)", type: "number", min: 0, max: 40320, step: 5, unit: "min" },
    ],
  },
  async run(_, o) {
    const title = String(o.title ?? "").trim();
    if (!title) throw new ToolError("Give the event a title.");
    const day = parseDate(o.date);
    const len = num(o.minutes, "Length", 1, 100000);
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Ultimate Tool Kit//ICS Event Creator//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
    ];
    lines.push(`UID:${crypto.randomUUID()}@ultimate-tool-kit`, `DTSTAMP:${stamp(Date.now())}`);
    if (o.allDay === true) {
      if (len > 3650) throw new ToolError("An all-day event can be up to 3,650 days.");
      lines.push(`DTSTART;VALUE=DATE:${dateOnly(day)}`, `DTEND;VALUE=DATE:${dateOnly(day + Math.ceil(len) * DAY)}`);
    } else {
      const zone = String(o.zone ?? "").trim() || "UTC";
      const start = zonedToUtc(day, clockIn(o.time, "start time"), zone);
      lines.push(`DTSTART:${stamp(start)}`, `DTEND:${stamp(start + len * 60000)}`);
    }
    lines.push(`SUMMARY:${text(title)}`);
    if (String(o.location ?? "").trim()) lines.push(`LOCATION:${text(String(o.location).trim())}`);
    if (String(o.notes ?? "").trim()) lines.push(`DESCRIPTION:${text(String(o.notes).trim())}`);
    if (o.repeat !== "none") {
      if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(o.repeat)) throw new ToolError("Pick how it repeats.");
      lines.push(`RRULE:FREQ=${o.repeat};COUNT=${num(o.count, "Times", 2, 999)}`);
    }
    const alarm = num(o.alarm, "Reminder", 0, 40320);
    if (alarm)
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${text(title)}`, `TRIGGER:-PT${alarm}M`, "END:VALARM");
    lines.push("END:VEVENT", "END:VCALENDAR");
    return lines.map(fold).join("\r\n") + "\r\n";
  },
  examples: [
    {
      name: "30 minutes in Kolkata",
      input: null,
      opts: { date: "2026-12-15" },
      expect: (s) => s.includes("DTSTART:20261215T043000Z\r\nDTEND:20261215T050000Z") && s.includes("TRIGGER:-PT15M"),
    },
    {
      name: "weekly, escaped text",
      input: null,
      opts: { date: "2026-12-15", repeat: "WEEKLY", title: "Lunch; bring, snacks" },
      expect: (s) => s.includes("RRULE:FREQ=WEEKLY;COUNT=4") && s.includes("SUMMARY:Lunch\\; bring\\, snacks"),
    },
    {
      name: "edge: all day, 2 days",
      input: null,
      opts: { date: "2026-12-31", allDay: true, minutes: 2, alarm: 0 },
      expect: (s) =>
        s.includes("DTSTART;VALUE=DATE:20261231") && s.includes("DTEND;VALUE=DATE:20270102") && !s.includes("VALARM"),
    },
    {
      name: "edge: long lines fold at 75",
      input: null,
      opts: { date: "2026-12-15", notes: "x".repeat(200) },
      expect: (s) => s.split("\r\n").every((l) => l.length <= 75),
    },
    {
      name: "invalid: bad zone",
      input: null,
      opts: { date: "2026-12-15", zone: "Moon/Base" },
      error: "isn't a time zone",
    },
  ],
};
export default def;
