import type { ToolDef } from "../../core/types";

// A studio: src/studios/dev/MarkdownEditor.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "markdown-editor",
  name: "Markdown Editor",
  category: "Text & writing",
  template: "studio",
  studio: () => import("../../studios/dev/MarkdownEditor"),
  keywords: ["markdown editor", "md editor", "write markdown", "readme editor", "markdown to html", "markdown preview"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Write Markdown with a formatting toolbar, see it side by side or as a preview, follow the outline, and save as .md or a standalone .html page. Saves as you type.",
  run: async () => null,
  examples: [
    { name: "bold from the toolbar wraps the selected words", input: null },
    { name: "edge: a numbered list button numbers each selected line", input: null },
    { name: "invalid: remote images don't load in the preview, it stays offline", input: null },
  ],
};
export default def;
