import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { size: number; format: OutFormat };

export default imageTool<Opt>({
  id: "seamless-tile-maker",
  name: "Seamless Tile Maker",
  keywords: ["seamless texture", "tileable image", "repeating background", "seamless pattern from photo"],
  about:
    "Turn a photo of a texture (grass, wood, fabric, stone) into a tile that repeats without visible seams, for backgrounds, games and 3D. It blends the edges with a shifted copy, so busy, even textures work best.",
  suffix: "-tile",
  options: {
    defaults: { size: 1024, format: "png" },
    fields: [
      {
        key: "size",
        label: "Tile size",
        type: "chips",
        choices: [
          [0, "Keep"],
          [256, "256"],
          [512, "512"],
          [1024, "1024"],
          [2048, "2048"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [
    { op: "ratio", w: 1, h: 1 },
    ...(o.size ? [{ op: "resize", width: o.size, height: o.size, fit: "exact", enlarge: true }] : []),
    { op: "seamless" },
  ],
});
