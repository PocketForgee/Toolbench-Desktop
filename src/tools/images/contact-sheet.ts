import { composeTool, OUT_FIELD } from "../_lib/imagetool";

type Opt = { cols: number; thumb: number; format: "jpg" | "png" | "webp" };

export default composeTool<Opt>({
  id: "contact-sheet",
  name: "Contact Sheet",
  keywords: ["contact sheet", "thumbnail sheet", "photo overview page", "proof sheet"],
  about:
    "Make one overview page of many photos as small thumbnails in a grid, whole and uncropped, for picking favourites, proofing a shoot or printing an index.",
  suffix: "",
  out: "contact-sheet",
  file: { hint: "Pick up to 400 photos." },
  checks: [
    "the grid has one cell per photo, columns as chosen (engine test grid_and_sheet_sizes)",
    "edge: photos of any shape fit their cell without cropping (engine)",
    "invalid: no photos picked says so (engine test)",
  ],
  options: {
    defaults: { cols: 6, thumb: 300, format: "jpg" },
    fields: [
      {
        key: "cols",
        label: "Columns",
        type: "chips",
        choices: [
          [4, "4"],
          [5, "5"],
          [6, "6"],
          [8, "8"],
          [10, "10"],
        ],
      },
      {
        key: "thumb",
        label: "Thumbnail size",
        type: "chips",
        choices: [
          [200, "Small"],
          [300, "Medium"],
          [450, "Large"],
        ],
      },
      OUT_FIELD,
    ],
  },
  layout: (o) => ({
    kind: "grid",
    cols: o.cols,
    cellW: o.thumb,
    cellH: o.thumb,
    gap: Math.round(o.thumb / 15),
    bg: "#f2f2f2",
    cover: false,
  }),
  encode: (o) => ({ format: o.format, quality: 82 }),
});
