import type { Stat, ToolDef } from "../../core/types";
import { iso, local, parseMoment, relative } from "../_lib/time";

const def: ToolDef<string, Stat[]> = {
  id: "timestamp-converter",
  name: "Timestamp Converter",
  category: "Developer",
  template: "converter",
  keywords: ["timestamp", "unix time", "epoch", "iso 8601", "date", "milliseconds", "convert"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about: "A Unix timestamp (s, ms, µs or ns) or a date, shown every common way. Tap a result to copy it.",
  async run(text) {
    if (!text.trim()) return [];
    const { ms, read } = parseMoment(text);
    const d = new Date(ms);
    const start = Date.UTC(d.getUTCFullYear(), 0, 1);
    return [
      { label: "ISO 8601 (UTC)", value: iso(ms) },
      { label: "Local time", value: local(ms) },
      { label: "Unix seconds", value: String(Math.floor(ms / 1000)) },
      { label: "Unix milliseconds", value: String(Math.round(ms)) },
      { label: "Relative", value: relative(ms, Date.now()) },
      { label: "Day of year (UTC)", value: String(Math.floor((ms - start) / 86_400_000) + 1) },
      { label: "Read as", value: read },
    ];
  },
  examples: [
    {
      name: "seconds",
      input: "1765535400",
      expect: (o) =>
        o[0]!.value === "2025-12-12T10:30:00.000Z" && o[3]!.value === "1765535400000" && o[6]!.value === "Unix seconds",
    },
    {
      name: "edge: an ISO date with an offset",
      input: "2026-12-12T16:00:00+05:30",
      expect: (o) =>
        o[0]!.value === "2026-12-12T10:30:00.000Z" && o[2]!.value === "1797071400" && o[5]!.value === "346",
    },
    {
      name: "edge: nanoseconds",
      input: "1765535400123456789",
      expect: (o) => o[0]!.value === "2025-12-12T10:30:00.123Z" && o[6]!.value === "Unix nanoseconds",
    },
    { name: "invalid: words", input: "next tuesday", error: "isn't a date" },
  ],
};
export default def;
