import { hex6, imageTool } from "../_lib/imagetool";
import { drawText, FONT_FIELD } from "../_lib/textstamp";
import { inkOn } from "../_lib/graphic";

type Opt = { text: string; place: "below" | "above" | "over"; font: string; size: number; bar: string };

export default imageTool<Opt>({
  id: "add-caption-to-image",
  name: "Add Caption to Image",
  keywords: ["caption on photo", "add caption under picture", "photo caption bar", "label a photo"],
  about:
    "Add a caption in a band below or above the photo, so nothing in the picture is covered, or across its foot over a dark strip. The text wraps to the width and picks black or white to suit the band.",
  suffix: "-caption",
  options: {
    defaults: { text: "Grandma's 80th, Pune, December 2026", place: "below", font: "sans", size: 4, bar: "#ffffff" },
    fields: [
      { key: "text", label: "Caption", type: "text", multiline: true },
      {
        key: "place",
        label: "Where",
        type: "segmented",
        choices: [
          ["below", "Below"],
          ["above", "Above"],
          ["over", "Over the foot"],
        ],
      },
      FONT_FIELD,
      { key: "size", label: "Size", type: "slider", min: 2, max: 12 },
      { key: "bar", label: "Band colour", type: "color", when: (o) => o.place !== "over" },
    ],
  },
  async ops(o) {
    const over = o.place === "over";
    const band = over ? "#000000a6" : hex6(o.bar);
    const d = await drawText({
      text: o.text,
      font: o.font,
      size: o.size,
      color: over ? "#ffffff" : inkOn(band),
      band,
      wrap: 0.9,
    });
    const stamp = { op: "stamp", png: d.png, width: 1, margin: 0 };
    if (over) return [{ ...stamp, anchor: "b" }];
    const pad = o.place === "below" ? { bottom: d.height } : { top: d.height };
    return [
      { op: "pad", ...pad, color: band },
      { ...stamp, anchor: o.place === "below" ? "b" : "t" },
    ];
  },
  checks: [
    "the band adds its height and the caption fills it (engine tests Pad and Stamp)",
    "edge: over the foot keeps the photo's size (engine)",
    "invalid: an empty caption is refused before any work",
  ],
});
