import { ToolError, type ToolDef } from "../../core/types";
import { writeCsv } from "../_lib/table";

type Opt = { delim: "," | ";" | "\t" };

const unesc = (s: string) => s.replace(/\\([nN,;\\])/g, (_, c: string) => (c === "n" || c === "N" ? "\n" : c));

/** 20261213T093000Z → 2026-12-13 09:30 UTC; with TZID the zone name follows; a DATE is all day. */
function when(value: string, params: string[]): [string, boolean] {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return [value, false];
  const day = `${m[1]}-${m[2]}-${m[3]}`;
  if (!m[4]) return [day, true];
  const tz = m[7]
    ? " UTC"
    : (params
        .find((p) => /^TZID=/i.test(p))
        ?.slice(5)
        .replace(/^"|"$/g, "") ?? "");
  return [`${day} ${m[4]}:${m[5]}${tz && !m[7] ? ` (${tz})` : tz}`, false];
}

const def: ToolDef<string, string, Opt> = {
  id: "ics-to-csv",
  name: "ICS to CSV",
  category: "Data",
  template: "converter",
  keywords: ["ics to csv", "calendar to excel", "ical to csv", "export calendar events", "ics converter"],
  io: { in: "text", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "Turn a calendar file (.ics from Google Calendar, Outlook or Apple) into a CSV of its events: title, start, end, all day, location, description, organiser and whether it repeats.",
  options: {
    defaults: { delim: "," },
    fields: [
      {
        key: "delim",
        label: "Separator",
        type: "segmented",
        choices: [
          [",", "Comma"],
          [";", "Semicolon"],
          ["\t", "Tab"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const lines: string[] = [];
    for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
      if (/^[ \t]/.test(raw) && lines.length) lines[lines.length - 1] += raw.slice(1);
      else lines.push(raw);
    }
    const rows: string[][] = [];
    let ev: Map<string, [string, string[]]> | null = null;
    let depth = 0;
    for (const line of lines) {
      const colon = line.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/);
      if (colon < 0) continue;
      const [name, ...params] = line.slice(0, colon).split(";");
      const key = name!.toUpperCase();
      const value = line.slice(colon + 1);
      if (key === "BEGIN" && value.toUpperCase() === "VEVENT") ev = new Map();
      else if (key === "BEGIN" && ev) depth++;
      else if (key === "END" && ev && depth) depth--;
      else if (key === "END" && value.toUpperCase() === "VEVENT" && ev) {
        const g = (k: string) => ev!.get(k);
        const [start, allDay] = g("DTSTART") ? when(g("DTSTART")![0], g("DTSTART")![1]) : ["", false];
        const [end] = g("DTEND") ? when(g("DTEND")![0], g("DTEND")![1]) : [""];
        const rule = g("RRULE")?.[0] ?? "";
        const freq = /FREQ=(\w+)/.exec(rule)?.[1]?.toLowerCase() ?? "";
        rows.push([
          unesc(g("SUMMARY")?.[0] ?? ""),
          start,
          end,
          allDay ? "yes" : "no",
          unesc(g("LOCATION")?.[0] ?? ""),
          unesc(g("DESCRIPTION")?.[0] ?? ""),
          (g("ORGANIZER")?.[0] ?? "").replace(/^mailto:/i, ""),
          freq,
        ]);
        ev = null;
      } else if (ev && !depth && !ev.has(key)) ev.set(key, [value, params]);
    }
    if (!rows.length) throw new ToolError("There's no event (BEGIN:VEVENT) in this calendar.");
    return writeCsv(
      [["title", "start", "end", "all day", "location", "description", "organizer", "repeats"], ...rows],
      [",", ";", "\t"].includes(o.delim) ? o.delim : ",",
    );
  },
  examples: [
    {
      name: "two events",
      input:
        "BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Team sync\\, weekly\nDTSTART;TZID=Asia/Kolkata:20261214T100000\nDTEND;TZID=Asia/Kolkata:20261214T103000\nRRULE:FREQ=WEEKLY\nLOCATION:Room 4\nDESCRIPTION:Agenda:\\n1. Plans\nBEGIN:VALARM\nDESCRIPTION:Reminder\nEND:VALARM\nEND:VEVENT\nBEGIN:VEVENT\nSUMMARY:Holiday\nDTSTART;VALUE=DATE:20261225\nORGANIZER;CN=Ana:mailto:ana@example.com\nEND:VEVENT\nEND:VCALENDAR",
      expect:
        'title,start,end,all day,location,description,organizer,repeats\n"Team sync, weekly",2026-12-14 10:00 (Asia/Kolkata),2026-12-14 10:30 (Asia/Kolkata),no,Room 4,"Agenda:\n1. Plans",,weekly\nHoliday,2026-12-25,,yes,,,ana@example.com,',
    },
    {
      name: "edge: UTC and folded lines",
      input: "BEGIN:VEVENT\nSUMMARY:Long\n  title\nDTSTART:20260101T080000Z\nEND:VEVENT",
      expect: "title,start,end,all day,location,description,organizer,repeats\nLong title,2026-01-01 08:00 UTC,,no,,,,",
    },
    { name: "invalid: no events", input: "BEGIN:VCALENDAR\nEND:VCALENDAR", error: "no event" },
  ],
};
export default def;
