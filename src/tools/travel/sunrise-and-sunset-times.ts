import { calc, row } from "../_lib/calc";
import { hhmm, parseDate, parseOffset, today } from "../_lib/dates";
import { parseLatLon } from "../_lib/geo";
import { sunDay } from "../_lib/astro";

type Opt = { place: string; date: string; offset: string };

const len = (ms: number) => `${Math.floor(ms / 3600000)} h ${Math.round((ms % 3600000) / 60000)} min`;

// NOAA solar-calculator equations, sunrise and sunset at the Sun's centre 0.833° below the horizon (refraction plus
// the Sun's radius), civil twilight at 6°. Tested (tests/astro.test.ts): London on 21 June 2026 rises 04:43 and sets
// 21:21 BST, as in the published tables (within a minute). Check: New Delhi, 1 Jan 2026 → 07:14 and 17:35 IST.
const def = calc<Opt>({
  id: "sunrise-and-sunset-times",
  name: "Sunrise & Sunset Times",
  category: "Travel",
  keywords: ["sunrise time", "sunset time", "day length", "golden hour", "civil twilight", "solar noon"],
  about:
    "Sunrise, sunset, solar noon, day length and twilight for any place and date, worked out on the device (no internet). Midnight sun and polar night included.",
  options: {
    defaults: { place: "28.6139, 77.2090", date: today(), offset: "+05:30" },
    fields: [
      { key: "place", label: "Place (lat, lon)", type: "text" },
      { key: "date", label: "Date", type: "date" },
      { key: "offset", label: "Local time, UTC offset", type: "text", placeholder: "+05:30" },
    ],
  },
  async run(_, o) {
    const [lat, lon] = parseLatLon(o.place);
    const day = parseDate(o.date);
    const off = parseOffset(o.offset);
    const s = sunDay(day, lat, lon);
    const c = sunDay(day, lat, lon, -6);
    const t = (ms: number | null) => (ms === null ? "—" : hhmm(ms, off));
    const polar =
      s.polar === "day"
        ? "Sun up all day (midnight sun)"
        : s.polar === "night"
          ? "Sun down all day (polar night)"
          : null;
    return {
      primary: polar
        ? { label: "today", value: polar }
        : { label: "sunrise / sunset", value: `${t(s.rise)} / ${t(s.set)}` },
      rows: [
        ["Solar noon", t(s.noon)],
        ["Day length", s.rise !== null && s.set !== null ? len(s.set - s.rise) : s.polar === "day" ? "24 h" : "0 h"],
        ["First light (civil dawn)", t(c.rise)],
        ["Last light (civil dusk)", t(c.set)],
      ],
      note: "Times for a flat horizon at sea level; hills and buildings shift them by a few minutes.",
    };
  },
  examples: [
    {
      name: "New Delhi, 1 Jan 2026",
      input: null,
      opts: { date: "2026-01-01" },
      expect: (o) => o.primary.value === "07:14 / 17:35" && row(o, "Solar noon") === "12:25",
    },
    {
      name: "London, 21 June 2026 (BST)",
      input: null,
      opts: { place: "51.5072, -0.1276", date: "2026-06-21", offset: "+01:00" },
      expect: (o) => /^04:4[34] \/ 21:2[12]$/.test(o.primary.value) && row(o, "Day length") === "16 h 38 min",
    },
    {
      name: "edge: Tromsø in June",
      input: null,
      opts: { place: "69.65, 18.96", date: "2026-06-21", offset: "+02:00" },
      expect: (o) => o.primary.value === "Sun up all day (midnight sun)",
    },
    { name: "invalid: bad offset", input: null, opts: { offset: "noon" }, error: "UTC offset" },
  ],
});
export default def;
