import { imageTool } from "../_lib/imagetool";

type Opt = { side: number; delay: number; loop: boolean };

export default imageTool<Opt>({
  id: "gif-maker",
  name: "GIF Maker",
  keywords: ["gif maker", "photos to gif", "animated gif from images", "make a gif"],
  about:
    "Turn photos or frames into an animated GIF, in the order you pick them. Every frame takes the first photo's shape; others are fitted inside it on white.",
  suffix: "",
  file: { many: true, hint: "Pick the frames in order (2 to 300).", noun: ["frame", "frames"] },
  options: {
    defaults: { side: 480, delay: 500, loop: true },
    fields: [
      {
        key: "side",
        label: "Size (longest side)",
        type: "chips",
        choices: [
          [240, "240"],
          [320, "320"],
          [480, "480"],
          [720, "720"],
          [1080, "1080"],
        ],
      },
      {
        key: "delay",
        label: "Each frame",
        type: "chips",
        choices: [
          [100, "0.1 s"],
          [200, "0.2 s"],
          [500, "0.5 s"],
          [1000, "1 s"],
          [2000, "2 s"],
        ],
      },
      { key: "loop", label: "Loop for ever", type: "toggle" },
    ],
  },
  job: { tool: "image-gif", opts: (o) => ({ ops: [], side: o.side, delay: o.delay, loop: o.loop, name: "animation" }) },
  checks: [
    "three frames make a GIF that reads back as three 64×48 frames (engine test mosaic_and_gif)",
    "edge: frames of other shapes are fitted inside the first one's (engine)",
    "invalid: a single photo is refused: 'at least two' (engine test)",
  ],
});
