import type { ToolDef } from "../../core/types";

// A studio: src/studios/SavedList.tsx, kept under the setting list:text-snippet-library.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "text-snippet-library",
  name: "Text Snippet Library",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/SavedList"),
  keywords: ["text snippets", "canned responses", "saved replies", "text expander", "clipboard snippets", "quick text"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Save text you type again and again (replies, addresses, signatures, code) with tags, find it by searching, and copy it in one tap. Kept on this device.",
  run: async () => null,
  examples: [
    { name: "Add snippet, write text and tags, Save: it is listed at the top", input: null },
    {
      name: "Search 'invoice' or '#work': only matching snippets show; Copy puts the text on the clipboard",
      input: null,
    },
    { name: "edge: Delete asks for a second tap; Export saves snippets.json", input: null },
  ],
};
export default def;
