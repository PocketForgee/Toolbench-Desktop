import type { ToolDef } from "../../core/types";

// Windows only. A studio: src/studios/desk/Organizer.tsx; the work is in src-tauri/src/desktop.rs.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "photo-organizer-by-date",
  name: "Photo Organizer by Date",
  category: "Files",
  template: "studio",
  studio: () => import("../../studios/desk/Organizer"),
  keywords: [
    "organize photos",
    "sort photos by date",
    "photo folders by month",
    "exif date sort",
    "camera roll organizer",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows"],
  about:
    "Move photos and videos into year and month folders by the date the camera saved, or the file date when there is none. Preview first; undo the last run.",
  run: async () => null,
  examples: [
    { name: "a photo goes to its EXIF year and month", input: null },
    { name: "edge: a photo without EXIF uses its file date", input: null },
    { name: "invalid: nothing is overwritten", input: null },
  ],
};
export default def;
