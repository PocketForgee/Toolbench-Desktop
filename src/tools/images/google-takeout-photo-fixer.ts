import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, ToolDef } from "../../core/types";

type Opt = { dateNames: boolean };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "google-takeout-photo-fixer",
  name: "Google Takeout Photo Fixer",
  category: "Images",
  template: "file",
  keywords: [
    "google takeout",
    "takeout json",
    "google photos download dates",
    "fix photo dates",
    "supplemental metadata",
    "restore exif",
  ],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  options: {
    defaults: { dateNames: false },
    fields: [
      {
        key: "dateNames",
        label: "Start names with the date taken",
        type: "toggle",
        hint: "2021-07-04 15.02.11 IMG_1.jpg",
      },
    ],
  },
  about:
    "Photos downloaded from Google Photos with Takeout lose their dates and places, which sit in .json files beside them. This writes the date taken and the place back into each photo and video, so galleries sort them right again. Pick the Takeout ZIP files, or the photos with their .json files.",
  file: {
    accept: ["application/zip", "application/json", "image/*", "video/*"],
    exts: [],
    reject: "",
    noun: ["file", "files"],
    verb: ["Fixing", "Fix dates"],
    hint: "Takeout ZIP files, or the photos and their .json files. Pick every part together.",
    hand: "fixed on this phone",
    many: true,
  },
  run(input, o, ctx) {
    // Dates go into photos as local time, in this phone's time zone.
    const tzMinutes = -new Date().getTimezoneOffset();
    return runJob("takeout", input, { dateNames: !!o.dateNames, tzMinutes }, ctx.signal);
  },
  examples: [
    {
      name: "a Takeout ZIP's photos and videos get their dates and places (engine test takeout_photos_get_their_dates_and_places_back)",
      input: { files: [] },
    },
    {
      name: "edge: an edited copy and a cut-short JSON name still find their JSON (engine test)",
      input: { files: [] },
    },
    { name: "invalid: files with no photos say what to pick (engine test)", input: { files: [] } },
  ],
};
export default def;
