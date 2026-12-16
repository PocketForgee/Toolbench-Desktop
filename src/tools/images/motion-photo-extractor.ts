import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, ToolDef } from "../../core/types";

type Opt = { keep: "video" | "still" | "both" };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "motion-photo-extractor",
  name: "Motion Photo Extractor",
  category: "Images",
  template: "file",
  keywords: [
    "motion photo",
    "samsung motion photo",
    "pixel top shot",
    "photo to video",
    "mp.jpg",
    "live photo android",
  ],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  options: {
    defaults: { keep: "video" },
    fields: [
      {
        key: "keep",
        label: "Save",
        type: "segmented",
        choices: [
          ["video", "The video"],
          ["still", "The photo alone"],
          ["both", "Both"],
        ],
      },
    ],
  },
  about:
    "Samsung and Pixel motion photos hide a short video inside the JPEG. This saves that clip as an MP4 that plays anywhere, or the photo alone, smaller, without it. iPhone Live Photos are two separate files already.",
  file: {
    accept: ["image/jpeg"],
    exts: ["jpg", "jpeg"],
    reject: "Not a JPEG photo. Motion photos are .jpg files.",
    noun: ["photo", "photos"],
    verb: ["Extracting", "Extract"],
    hint: "Motion photos from a Samsung or Pixel camera (often named …MP.jpg).",
    hand: "done on this phone",
    thumbs: true,
  },
  run(input, o, ctx) {
    return runJob("formats", input, { op: "motion", keep: o.keep }, ctx.signal);
  },
  examples: [
    {
      name: "the MP4 after the photo comes out whole (engine test motion_photos_give_up_their_video…)",
      input: { files: [] },
    },
    { name: "edge: keeping the photo alone drops the video bytes (engine test)", input: { files: [] } },
    { name: "invalid: a plain photo has no video, and says so (engine test)", input: { files: [] } },
  ],
};
export default def;
