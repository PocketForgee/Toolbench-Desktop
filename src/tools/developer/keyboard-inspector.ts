import type { ToolDef } from "../../core/types";

// A studio: the screen is src/studios/KeyboardInspector.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "keyboard-inspector",
  name: "Keyboard Inspector",
  category: "Developer",
  template: "studio",
  studio: () => import("../../studios/KeyboardInspector"),
  keywords: ["keycode", "javascript key code", "event.key", "keyboard event", "key tester", "which key"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Press any key to see its key, code, keyCode, location and modifiers, ready to copy into your code. Also shows what phone keyboards send while you type.",
  run: async () => null,
  examples: [
    { name: 'Shift+A shows key "A", code "KeyA", keyCode 65 and Shift', input: null },
    { name: 'edge: a phone keyboard shows key "Unidentified" (229) and the typed text from beforeinput', input: null },
    { name: "edge: the right Ctrl key shows location 2 (Right)", input: null },
  ],
};
export default def;
