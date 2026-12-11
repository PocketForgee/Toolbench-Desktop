import type { Stat, ToolDef } from "../../core/types";
import { iso, parseMoment } from "../_lib/time";

const def: ToolDef<string, Stat[]> = {
  id: "unix-timestamp",
  name: "Unix Timestamp",
  category: "Developer",
  template: "text",
  keywords: ["unix", "epoch", "timestamp", "now", "current time", "seconds since 1970"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about: "The Unix time now, or of any date you type. Tap a result to copy it.",
  async run(text) {
    const ms = text.trim() ? parseMoment(text).ms : Date.now();
    return [
      { label: text.trim() ? "Unix seconds" : "Unix seconds now", value: String(Math.floor(ms / 1000)) },
      { label: "Unix milliseconds", value: String(Math.round(ms)) },
      { label: "ISO 8601 (UTC)", value: iso(ms) },
    ];
  },
  examples: [
    {
      name: "now when empty",
      input: "",
      expect: (o) => o[0]!.label === "Unix seconds now" && Math.abs(Number(o[0]!.value) - Date.now() / 1000) < 5,
    },
    {
      name: "a date",
      input: "2000-01-01",
      expect: (o) => o[0]!.value === "946684800" && o[2]!.value === "2000-01-01T00:00:00.000Z",
    },
    { name: "edge: before 1970", input: "1969-12-31T23:59:59Z", expect: (o) => o[0]!.value === "-1" },
    { name: "invalid: nonsense", input: "soon", error: "isn't a date" },
  ],
};
export default def;
