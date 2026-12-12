import type { ToolDef } from "../../core/types";

// A studio: src/studios/SavedList.tsx, kept under the setting list:bookmark-manager.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "bookmark-manager",
  name: "Bookmark Manager",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/SavedList"),
  keywords: ["bookmark manager", "save links", "reading list", "link organizer", "import bookmarks", "favorites"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Keep links with titles and tags, search them, and import or export the bookmarks file every browser reads. Kept on this device; nothing is fetched.",
  run: async () => null,
  examples: [
    { name: "Add bookmark 'example.com/docs': saved as https://example.com/docs titled example.com", input: null },
    {
      name: "Import a browser's exported bookmarks.html: folders become tags, links already saved are skipped",
      input: null,
    },
    { name: "edge: 'not a link' is refused; Export writes bookmarks.html for any browser", input: null },
  ],
};
export default def;
