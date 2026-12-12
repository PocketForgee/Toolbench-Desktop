import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { DAY, longDate, parseDate, today } from "../_lib/dates";

type Opt = { dir: string; date: string; hy: number; hm: string; hd: number; cal: string };

const MONTHS = [
  "Muharram",
  "Safar",
  "Rabi al-Awwal",
  "Rabi al-Thani",
  "Jumada al-Ula",
  "Jumada al-Akhirah",
  "Rajab",
  "Shaban",
  "Ramadan",
  "Shawwal",
  "Dhu al-Qadah",
  "Dhu al-Hijjah",
];
const CALS: Record<string, string> = {
  "islamic-umalqura": "Umm al-Qura (Saudi Arabia)",
  "islamic-civil": "Tabular (civil)",
};

/** Hijri year, month, day of a UTC day, from the device's calendar data (ICU). */
export function toHijri(t: number, cal = "islamic-umalqura") {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat(`en-u-ca-${cal}-nu-latn`, {
      timeZone: "UTC",
      year: "numeric",
      month: "numeric",
      day: "numeric",
    })
      .formatToParts(t + DAY / 2)
      .map((x) => [x.type, x.value]),
  );
  return { y: +p.year!, m: +p.month!, d: +p.day! };
}
/** The Gregorian day of a Hijri date: estimate from the mean month, then step to the exact day. */
export function fromHijri(y: number, m: number, d: number, cal = "islamic-umalqura") {
  const guess = Math.round((y - 1) * 354.36667 + (m - 1) * 29.530589 + (d - 1)) - 492148; // 1 Muharram 1 AH ≈ 16 July 622
  for (let k = 0; k <= 6; k++)
    for (const s of k ? [k, -k] : [0]) {
      const t = (guess + s) * DAY;
      const h = toHijri(t, cal);
      if (h.y === y && h.m === m && h.d === d) return t;
    }
  return null;
}

// Uses the Umm al-Qura tables built into the device (or the tabular civil calendar). Checks: 18 Feb 2026 = 1 Ramadan
// 1447, 20 Mar 2026 = 1 Shawwal 1447 (Eid al-Fitr), 16 Jun 2026 = 1 Muharram 1448. Local moon sighting can differ by a day.
const def = calc<Opt>({
  id: "hijri-gregorian-converter",
  name: "Hijri ↔ Gregorian Converter",
  category: "Utilities",
  keywords: [
    "hijri converter",
    "islamic date",
    "hijri to gregorian",
    "gregorian to hijri",
    "umm al qura",
    "ramadan date",
  ],
  about:
    "Convert dates between the Islamic (Hijri) and Gregorian calendars, using the Umm al-Qura calendar of Saudi Arabia or the tabular civil calendar.",
  options: {
    defaults: { dir: "toHijri", date: today(), hy: 1447, hm: "9", hd: 1, cal: "islamic-umalqura" },
    fields: [
      {
        key: "dir",
        label: "Convert",
        type: "segmented",
        choices: [
          ["toHijri", "Gregorian → Hijri"],
          ["toGreg", "Hijri → Gregorian"],
        ],
      },
      { key: "date", label: "Date", type: "date", when: (o) => o.dir !== "toGreg" },
      { key: "hy", label: "Hijri year", type: "number", min: 1, max: 1600, step: 1, when: (o) => o.dir === "toGreg" },
      {
        key: "hm",
        label: "Month",
        type: "select",
        choices: MONTHS.map((n, i) => [String(i + 1), `${i + 1}. ${n}`]),
        when: (o) => o.dir === "toGreg",
      },
      { key: "hd", label: "Day", type: "number", min: 1, max: 30, step: 1, when: (o) => o.dir === "toGreg" },
      { key: "cal", label: "Calendar", type: "segmented", choices: Object.entries(CALS) },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(CALS, o.cal)) throw new ToolError("Pick a calendar.");
    if (o.dir === "toGreg") {
      const y = num(o.hy, "Hijri year", 1, 1600);
      const m = num(Number(o.hm), "Month", 1, 12);
      const d = num(o.hd, "Day", 1, 30);
      const t = fromHijri(y, m, d, o.cal);
      if (t === null) throw new ToolError(`${MONTHS[m - 1]} ${y} has only 29 days in this calendar.`);
      return {
        primary: { label: `${d} ${MONTHS[m - 1]} ${y} AH`, value: longDate(t) },
        rows: [
          ["ISO date", new Date(t).toISOString().slice(0, 10)],
          ["Calendar", CALS[o.cal]!],
        ],
      };
    }
    const t = parseDate(o.date);
    const h = toHijri(t, o.cal);
    const next = fromHijri(h.m === 12 ? h.y + 1 : h.y, h.m === 12 ? 1 : h.m + 1, 1, o.cal);
    return {
      primary: { label: longDate(t), value: `${h.d} ${MONTHS[h.m - 1]} ${h.y} AH` },
      rows: [
        ["Numeric", `${h.d}/${h.m}/${h.y}`],
        ["Days in this month", next === null ? "—" : String(Math.round((next - (t - (h.d - 1) * DAY)) / DAY))],
        ["Calendar", CALS[o.cal]!],
      ],
    };
  },
  examples: [
    {
      name: "start of Ramadan 1447",
      input: null,
      opts: { date: "2026-02-18" },
      expect: (o) => o.primary.value === "1 Ramadan 1447 AH",
    },
    {
      name: "Eid al-Fitr back to Gregorian",
      input: null,
      opts: { dir: "toGreg", hy: 1447, hm: "10", hd: 1 },
      expect: (o) => o.primary.value === "Fri, 20 Mar 2026",
    },
    {
      name: "edge: Islamic new year 1448",
      input: null,
      opts: { date: "2026-06-16" },
      expect: (o) => o.primary.value === "1 Muharram 1448 AH" && row(o, "Numeric") === "1/1/1448",
    },
    {
      name: "invalid: 30th of a 29-day month",
      input: null,
      opts: { dir: "toGreg", hy: 1447, hm: "10", hd: 30, cal: "islamic-civil" },
      error: "only 29 days",
    },
  ],
});
export default def;
