import { ToolError } from "../../core/types";
import { imageTool, pct } from "../_lib/imagetool";

type Opt = { order: "ymd" | "mdy" | "dmy" | "iso"; color: string; size: number; anchor: string; date: string };

export default imageTool<Opt>({
  id: "photo-date-stamp",
  name: "Photo Date Stamp",
  keywords: ["date stamp photo", "add date to photo", "film camera date", "timestamp on picture"],
  about:
    "Print the date a photo was taken in its corner, in the glowing orange digits of an old film camera. The date comes from each photo's own camera data (EXIF); for a photo without one, type the date to use.",
  suffix: "-dated",
  options: {
    defaults: { order: "ymd", color: "#ff8c1a", size: 5, anchor: "br", date: "" },
    fields: [
      {
        key: "order",
        label: "Style",
        type: "segmented",
        choices: [
          ["ymd", "'26 12 13"],
          ["mdy", "12 13 '26"],
          ["dmy", "13 12 '26"],
          ["iso", "2026-12-13"],
        ],
      },
      {
        key: "color",
        label: "Colour",
        type: "chips",
        choices: [
          ["#ff8c1a", "Orange"],
          ["#ffd23f", "Yellow"],
          ["#ff3b30", "Red"],
          ["#ffffff", "White"],
        ],
      },
      { key: "size", label: "Size", type: "slider", min: 2, max: 12 },
      {
        key: "anchor",
        label: "Corner",
        type: "segmented",
        choices: [
          ["br", "Bottom right"],
          ["bl", "Bottom left"],
          ["tr", "Top right"],
          ["tl", "Top left"],
        ],
      },
      { key: "date", label: "Date to print (empty: from each photo)", type: "text", placeholder: "'26 12 13" },
    ],
  },
  ops(o) {
    const date = String(o.date ?? "").trim();
    if (date && !/^[\d '\-.:]{1,24}$/.test(date))
      throw new ToolError("The date can use digits, spaces, ' - . and : only.");
    return [{ op: "dateStamp", date, order: o.order, color: o.color, size: pct(o.size, 5), anchor: o.anchor }];
  },
  checks: [
    "the date is read from EXIF (engine test exif_date_is_read_from_the_exif_block)",
    "edge: each digit lights the right bars (engine test seven_segment)",
    "invalid: a photo with no date and none typed is skipped with a clear message (engine)",
  ],
});
