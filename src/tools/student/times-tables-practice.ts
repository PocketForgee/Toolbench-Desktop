import type { ToolDef } from "../../core/types";

// A studio: src/studios/TimesTables.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "times-tables-practice",
  name: "Times Tables Practice",
  category: "Student",
  template: "studio",
  studio: () => import("../../studios/TimesTables"),
  keywords: [
    "times tables",
    "multiplication practice",
    "multiplication quiz",
    "maths drill",
    "tables test",
    "mental maths",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Quick-fire multiplication practice: choose any tables from 2 to 20, up to ×10, ×12 or ×20, and 10, 20 or 50 questions. A missed fact comes back once at the end, and the score shows which ones to practise.",
  run: async () => null,
  examples: [
    { name: "Tables 2–10, 20 questions: type each answer and press Enter", input: null },
    { name: "A wrong answer shows the right one and asks the question again at the end", input: null },
    { name: "edge: only the 7 table, ×20: every question has a 7 in it", input: null },
  ],
};
export default def;
