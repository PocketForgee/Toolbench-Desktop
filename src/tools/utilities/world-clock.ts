import type { ToolDef } from "../../core/types";

// A studio: src/studios/WorldClock.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "world-clock",
  name: "World Clock",
  category: "Utilities",
  template: "studio",
  studio: () => import("../../studios/WorldClock"),
  keywords: [
    "world clock",
    "time in other countries",
    "city times",
    "time zones now",
    "international clock",
    "what time is it in",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "The time now in the cities you care about, ticking each second, with the hour difference from you and whether it's night there. Your list stays on this device.",
  run: async () => null,
  examples: [
    {
      name: "Opens with UTC, London, New York, Dubai and Tokyo, each ticking with its difference from you",
      input: null,
    },
    { name: "Type Mumbai and Add city: Kolkata (India) joins the list", input: null },
    { name: "edge: a city past midnight shows the next day and night", input: null },
  ],
};
export default def;
