import { imageTool } from "../_lib/imagetool";

type Opt = { colors: number; detail: number; smooth: boolean };

export default imageTool<Opt>({
  id: "image-to-svg-trace",
  name: "Image to SVG (Trace)",
  keywords: ["image to svg", "trace bitmap to vector", "png to svg", "vectorize logo"],
  about:
    "Turn a logo, icon, drawing or signature into a sharp SVG vector by tracing its shapes in a few flat colours. Best on simple pictures with clear edges; photos come out as a poster-like picture. Two colours gives a clean black-and-white trace.",
  suffix: "",
  options: {
    defaults: { colors: 2, detail: 500, smooth: true },
    fields: [
      {
        key: "colors",
        label: "Colours",
        type: "chips",
        choices: [
          [2, "2 (black & white)"],
          [4, "4"],
          [8, "8"],
          [16, "16"],
        ],
      },
      { key: "detail", label: "Detail", type: "slider", min: 100, max: 1200, step: 50, ends: ["Simpler", "Finer"] },
      { key: "smooth", label: "Smooth curves", type: "toggle" },
    ],
  },
  job: { tool: "image-trace", opts: (o) => ({ colors: o.colors, detail: o.detail, smooth: o.smooth }) },
  checks: [
    "a ring traces to an outline and a hole (engine test a_ring_traces_to_an_outline_with_a_hole)",
    "edge: transparent pixels stay empty (engine)",
    "invalid: a file that isn't a picture is skipped with a clear message (engine test)",
  ],
});
