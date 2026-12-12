import { composeTool, OUT_FIELD } from "../_lib/imagetool";

type Opt = { gap: number; bg: string; format: "jpg" | "png" | "webp" };

export default composeTool<Opt>({
  id: "stitch-screenshots-vertical",
  name: "Stitch Screenshots (Vertical)",
  keywords: ["stitch screenshots", "long screenshot", "join screenshots vertically", "combine chat screenshots"],
  about:
    "Join screenshots one under another into one tall image, for a long chat, an article or a receipt. Each is scaled to the narrowest width so the edges line up.",
  suffix: "",
  out: "stitched",
  checks: [
    "two pictures 100 and 200 wide make one 100 wide, heights added plus the gap (engine test stitch_matches_widths)",
    "edge: a gap of 0 butts them together (engine test)",
    "invalid: no photos picked says so (engine test)",
  ],
  options: {
    defaults: { gap: 0, bg: "#ffffff", format: "png" },
    fields: [
      {
        key: "gap",
        label: "Gap between",
        type: "chips",
        choices: [
          [0, "None"],
          [8, "8 px"],
          [16, "16 px"],
          [32, "32 px"],
        ],
      },
      { key: "bg", label: "Gap colour", type: "color", when: (o) => o.gap !== 0 },
      OUT_FIELD,
    ],
  },
  layout: (o) => ({ kind: "stitch", vertical: true, gap: o.gap, bg: o.bg, size: 0 }),
  encode: (o) => ({ format: o.format, bg: o.bg }),
});
