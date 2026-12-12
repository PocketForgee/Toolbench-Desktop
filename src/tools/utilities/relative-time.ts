import type { ToolDef } from "../../core/types";
import { DAY, ymd } from "../_lib/dates";
import { parseMoment, relative } from "../_lib/time";

type Opt = { from: string };

// Each line's date against a reference moment (now by default): "in 3 days" plus the exact gap in calendar units.
// Check: from 2026-12-12T00:00Z, 2027-03-01 → "in 2 months" (Intl counts 30-day months), 2 months 17 days; 2026-12-11T22:00Z → "2 hours ago".
const def: ToolDef<string, string, Opt> = {
  id: "relative-time",
  name: "Relative Time",
  category: "Utilities",
  template: "text",
  keywords: ["relative time", "time ago", "how long ago", "how long until", "humanize date", "from now"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turn dates and timestamps into “3 days ago” or “in 2 months”, with the exact gap, one per line. Measured from now or from a date you choose.",
  options: {
    defaults: { from: "" },
    fields: [{ key: "from", label: "Measure from (empty = now)", type: "text", placeholder: "2026-12-12T09:00:00Z" }],
  },
  async run(text, o) {
    const from = String(o.from ?? "").trim() ? parseMoment(String(o.from)).ms : Date.now();
    return text
      .split("\n")
      .filter((l) => l.trim())
      .map((l) => {
        const { ms } = parseMoment(l);
        const [a, b] = ms < from ? [ms, from] : [from, ms];
        const aDay = Math.floor(a / DAY) * DAY;
        let bDay = Math.floor(b / DAY) * DAY;
        if (b - bDay < a - aDay) bDay -= DAY; // borrow a day when the later clock time is earlier
        const g = ymd(aDay, bDay);
        const parts = [
          g.y && `${g.y} year${g.y === 1 ? "" : "s"}`,
          g.m && `${g.m} month${g.m === 1 ? "" : "s"}`,
          g.d && `${g.d} day${g.d === 1 ? "" : "s"}`,
        ].filter(Boolean);
        const h = Math.floor((b - bDay - (a - aDay)) / 3600000);
        return `${l.trim()}: ${relative(ms, from)}${parts.length ? ` (${parts.join(", ")}${h ? `, ${h} h` : ""})` : ""}`;
      })
      .join("\n");
  },
  examples: [
    {
      name: "months ahead",
      input: "2027-03-01T00:00:00Z",
      opts: { from: "2026-12-12T00:00:00Z" },
      expect: "2027-03-01T00:00:00Z: in 2 months (2 months, 17 days)",
    },
    {
      name: "hours ago",
      input: "2026-12-11T22:00:00Z",
      opts: { from: "2026-12-12T00:00:00Z" },
      expect: "2026-12-11T22:00:00Z: 2 hours ago",
    },
    {
      name: "edge: several lines and a timestamp",
      input: "2026-12-13\n1765497600",
      opts: { from: "2026-12-12T00:00:00Z" },
      expect: (s) => s.split("\n").length === 2 && s.startsWith("2026-12-13: tomorrow"),
    },
    { name: "invalid: not a date", input: "soonish", opts: { from: "2026-12-12" }, error: "isn't a date" },
  ],
};
export default def;
