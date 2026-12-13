import type { ToolDef } from "../../core/types";

// A studio: src/studios/dev/Playground.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "html-css-js-playground",
  name: "HTML / CSS / JS Playground",
  category: "Developer",
  template: "studio",
  studio: () => import("../../studios/dev/Playground"),
  keywords: [
    "html css js playground",
    "code playground",
    "web editor",
    "try html",
    "frontend sandbox",
    "codepen offline",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Edit HTML, CSS and JavaScript and see the page run as you type, with its console output. The page runs sealed off: no internet and no access to the app. Save as one .html file.",
  run: async () => null,
  examples: [
    { name: "a button's click handler logs to the console", input: null },
    { name: "edge: a script error shows in red with its line", input: null },
    { name: "invalid: fetch to the internet is blocked by the sandbox", input: null },
  ],
};
export default def;
