import type { ToolDef } from "../../core/types";

// A studio: src/studios/dev/Playground.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "javascript-playground",
  name: "JavaScript Playground",
  category: "Developer",
  template: "studio",
  studio: () => import("../../studios/dev/Playground"),
  keywords: ["javascript playground", "js console", "run javascript", "js sandbox", "try js", "javascript repl"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Run JavaScript and see console.log output, errors and rejected promises. Runs offline in a sealed frame with no internet or app access; saved as you type.",
  run: async () => null,
  examples: [
    { name: "console.log of an array prints it as JSON", input: null },
    { name: "edge: an uncaught error prints in red", input: null },
    { name: "invalid: an infinite loop can be stopped by leaving the screen", input: null },
  ],
};
export default def;
