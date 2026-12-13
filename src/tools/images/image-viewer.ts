import type { ToolDef } from "../../core/types";

// A studio: src/studios/ImageViewer.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "image-viewer",
  name: "Image Viewer",
  category: "Images",
  template: "studio",
  studio: () => import("../../studios/ImageViewer"),
  keywords: ["image viewer", "photo viewer", "open heic tiff avif", "slideshow viewer"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Look at pictures in nearly any format (JPG, PNG, WebP, GIF, AVIF, SVG, BMP, ICO, TIFF, and HEIC on Android): zoom in and pan, turn, step through a batch, or play a slideshow. Shows each picture's size in pixels and on disk.",
  run: async () => null,
  examples: [
    { name: "Pick 5 photos: the first fills the screen with '1 of 5', Next steps on", input: null },
    { name: "Double-tap zooms in 2.5×, drag pans, Fit goes back", input: null },
    { name: "edge: a damaged file says it can't be opened; the others still show", input: null },
  ],
};
export default def;
