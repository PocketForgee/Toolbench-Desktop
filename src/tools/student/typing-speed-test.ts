import type { ToolDef } from "../../core/types";

// A studio: src/studios/TypingTest.tsx, counting in src/studios/learn/model.ts (tested in tests/learn.test.ts).
const def: ToolDef<null, null, Record<string, never>> = {
  id: "typing-speed-test",
  name: "Typing Speed Test",
  category: "Student",
  template: "studio",
  studio: () => import("../../studios/TypingTest"),
  keywords: ["typing speed test", "wpm test", "typing test", "words per minute", "typing accuracy", "keyboard speed"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Type a short passage for 30 seconds, 1 or 2 minutes. Shows net words per minute (a word is 5 characters, less one for each mistake left in), raw speed and accuracy, and keeps your best.",
  run: async () => null,
  examples: [
    { name: "The clock starts with the first key; mistakes turn pink as you type", input: null },
    { name: "50 characters in 30 s with 2 mistakes: 20 raw WPM, 16 net, 96% accurate", input: null },
    { name: "edge: pasting is blocked, and the best score is kept between visits", input: null },
  ],
};
export default def;
