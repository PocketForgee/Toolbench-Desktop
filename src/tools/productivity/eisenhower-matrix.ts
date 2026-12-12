import type { ToolDef } from "../../core/types";

type Opt = Record<string, never>;

const BOXES: [string, string][] = [
  ["Do first (urgent and important)", "Do it today."],
  ["Schedule (important, not urgent)", "Put a time in the calendar."],
  ["Delegate (urgent, not important)", "Hand it on, or do it quickly."],
  ["Drop (neither)", "Let it go."],
];

// Mark tasks with ! for urgent and * for important (anywhere in the line); the four boxes follow Eisenhower's
// urgent/important split. Check: "Pay rent !*", "Plan Q1 *", "Reply to Sam !", "Scroll news" → one task in each box.
const def: ToolDef<string, string, Opt> = {
  id: "eisenhower-matrix",
  name: "Eisenhower Matrix",
  category: "Productivity",
  template: "text",
  keywords: [
    "eisenhower matrix",
    "urgent important",
    "priority matrix",
    "prioritize tasks",
    "do schedule delegate delete",
    "task triage",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Sort a to-do list into Do first, Schedule, Delegate and Drop: add ! to urgent tasks and * to important ones.",
  options: { defaults: {}, fields: [] },
  async run(text) {
    const box: string[][] = [[], [], [], []];
    for (const raw of text.split("\n")) {
      const l = raw.trim().replace(/^[-•*]\s+/, "");
      if (!l) continue;
      const urgent = l.includes("!");
      const important = l.includes("*");
      const name = l.replace(/[!*]/g, "").replace(/\s+/g, " ").trim() || l;
      box[important ? (urgent ? 0 : 1) : urgent ? 2 : 3]!.push(name);
    }
    if (!box.some((b) => b.length)) return "";
    return BOXES.map(
      ([h, tip], i) =>
        `${h}: ${box[i]!.length}\n${box[i]!.length ? box[i]!.map((t) => `  ☐ ${t}`).join("\n") : "  (none)"}\n  ${tip}`,
    ).join("\n\n");
  },
  examples: [
    {
      name: "one in each box",
      input: "Pay rent !*\nPlan Q1 *\nReply to Sam !\nScroll news",
      expect: (s) =>
        s.includes("Do first (urgent and important): 1\n  ☐ Pay rent") &&
        s.includes("Schedule (important, not urgent): 1\n  ☐ Plan Q1") &&
        s.includes("Drop (neither): 1\n  ☐ Scroll news"),
    },
    { name: "bullets are kept clean", input: "- Call bank * !", expect: (s) => s.includes("☐ Call bank") },
    { name: "edge: empty", input: "  \n", expect: "" },
    {
      name: "edge: nothing urgent",
      input: "Read",
      expect: (s) => s.includes("Do first (urgent and important): 0\n  (none)"),
    },
  ],
};
export default def;
