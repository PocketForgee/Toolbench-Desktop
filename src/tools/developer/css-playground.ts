import type { ToolDef } from "../../core/types";

// A studio: src/studios/dev/Playground.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "css-playground",
  name: "CSS Playground",
  category: "Developer",
  template: "studio",
  studio: () => import("../../studios/dev/Playground"),
  keywords: ["css playground", "try css", "css editor", "style tester", "css sandbox", "live css"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Style a sample card (or your own HTML) and see the CSS apply as you type. Runs offline in a sealed frame; save the page as .html.",
  run: async () => null,
  examples: [
    { name: "changing the colour updates the preview", input: null },
    { name: "edge: invalid CSS is ignored like in a browser", input: null },
    { name: "invalid: an empty stylesheet shows plain HTML", input: null },
  ],
};
export default def;
