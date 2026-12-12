import { FORMAT_FIELD, hex6, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { deg: number; fine: number; bg: string; format: OutFormat };

export default imageTool<Opt>({
  id: "image-rotator",
  name: "Image Rotator",
  keywords: ["rotate image", "turn photo", "straighten picture", "rotate by angle"],
  about: "Turn pictures by a quarter turn without any loss, or by any angle to straighten a tilted horizon.",
  suffix: "-rotated",
  options: {
    defaults: { deg: 90, fine: 0, bg: "#ffffff", format: "same" },
    fields: [
      {
        key: "deg",
        label: "Turn",
        type: "chips",
        choices: [
          [0, "None"],
          [90, "90° right"],
          [180, "180°"],
          [270, "90° left"],
        ],
      },
      { key: "fine", label: "Fine angle", type: "slider", min: -45, max: 45 },
      { key: "bg", label: "Corners in JPG", type: "color" },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [{ op: "rotate", deg: o.deg }, ...(o.fine ? [{ op: "rotate", deg: o.fine }] : [])],
  encode: (o) => ({ format: o.format, bg: hex6(o.bg, "Corner colour") }),
});
