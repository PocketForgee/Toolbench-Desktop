import { hex6, imageTool } from "../_lib/imagetool";
import { drawText } from "../_lib/textstamp";

type Opt = { kind: string; bg: string; dark: boolean; pad: number; shadow: boolean; shape: string; label: string };

/** Backdrops: two colours make a diagonal gradient (crates/engine/src/frame.rs). */
const BACKDROPS: [string, string][] = [
  ["#f6d5a8,#b6a6e9", "Peach to lavender"],
  ["#a7c7e7,#c3e8c8", "Sky to sage"],
  ["#2b2838,#4b3f72", "Night"],
  ["#f7f2e8", "Paper"],
  ["#ffffff", "White"],
  ["none", "Transparent"],
];

export default imageTool<Opt>({
  id: "screenshot-studio",
  name: "Screenshot Studio",
  keywords: ["beautify screenshot", "screenshot background", "pretty screenshot for twitter", "screenshot with shadow"],
  about:
    "Make a plain screenshot ready to post or put in slides: rounded corners or a window frame, a soft shadow, a gradient backdrop and room around it, at a fixed shape like 16:9 if you want. Do a whole batch with the same look.",
  suffix: "-studio",
  options: {
    defaults: { kind: "plain", bg: "#f6d5a8,#b6a6e9", dark: false, pad: 8, shadow: true, shape: "0", label: "" },
    fields: [
      {
        key: "kind",
        label: "Frame",
        type: "select",
        choices: [
          ["plain", "Rounded corners"],
          ["browser", "Browser"],
          ["mac", "macOS window"],
          ["windows", "Windows window"],
          ["phone", "Phone"],
          ["laptop", "Laptop"],
        ],
      },
      {
        key: "label",
        label: "Address or title (optional)",
        type: "text",
        when: (o) => o.kind === "browser" || o.kind === "mac",
      },
      { key: "dark", label: "Dark frame", type: "toggle", when: (o) => o.kind !== "plain" },
      { key: "bg", label: "Backdrop", type: "select", choices: BACKDROPS },
      { key: "pad", label: "Room around it", type: "slider", min: 0, max: 25 },
      { key: "shadow", label: "Shadow", type: "toggle" },
      {
        key: "shape",
        label: "Shape",
        type: "chips",
        choices: [
          ["0", "Snug"],
          ["1.7778", "16:9"],
          ["1", "1:1"],
          ["0.8", "4:5"],
          ["0.5625", "9:16"],
        ],
      },
    ],
  },
  async ops(o) {
    const text = String(o.label ?? "").trim();
    const label =
      text && (o.kind === "browser" || o.kind === "mac")
        ? (await drawText({ text, size: 3, color: o.dark ? "#cdcbd6" : "#46444f", weight: 500, wrap: 5 })).png
        : "";
    // Each colour of a gradient is checked; "none" stays transparent.
    const bg =
      o.bg === "none"
        ? "none"
        : String(o.bg)
            .split(",")
            .map((c) => hex6(c))
            .join(",");
    return [
      {
        op: "frame",
        kind: o.kind,
        dark: Boolean(o.dark),
        bg,
        pad: Number(o.pad) || 0,
        shadow: Boolean(o.shadow),
        label,
        ratio: Number(o.shape) || 0,
      },
    ];
  },
  encode: () => ({ format: "png" }),
  checks: [
    "the screenshot sits inside its frame on the backdrop (engine test every_frame_holds_the_screenshot_inside_it)",
    "edge: 16:9 widens the backdrop to exactly 16:9, gradient corner to corner (engine test)",
    "invalid: a file that isn't a picture is skipped with a clear message (engine test)",
  ],
});
