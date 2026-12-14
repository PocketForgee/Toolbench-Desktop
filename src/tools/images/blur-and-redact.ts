import {
  BOX_DEFAULTS,
  BOX_FIELDS,
  box,
  FORMAT_FIELD,
  imageTool,
  type BoxOpt,
  type OutFormat,
  boxStage,
} from "../_lib/imagetool";

type Opt = BoxOpt & { how: "black" | "blur" | "pixelate"; format: OutFormat };

export default imageTool<Opt>({
  id: "blur-and-redact",
  name: "Blur & Redact",
  keywords: ["redact image", "black out text in photo", "blur part of picture", "hide personal info in screenshot"],
  about:
    "Hide part of a photo or screenshot: a solid black box (safe for documents), a heavy blur or big pixels. A black box can't be undone; blur and pixels of small text sometimes can, so use black for anything secret.",
  stage: boxStage<Opt>(),
  suffix: "-redacted",
  options: {
    defaults: { how: "black", ...BOX_DEFAULTS, format: "png" },
    fields: [
      {
        key: "how",
        label: "Hide with",
        type: "segmented",
        choices: [
          ["black", "Black box"],
          ["blur", "Blur"],
          ["pixelate", "Pixels"],
        ],
      },
      ...BOX_FIELDS,
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [
    {
      op: "region",
      ...box(o),
      ops:
        o.how === "black"
          ? [{ op: "fill", color: "#000000" }]
          : o.how === "blur"
            ? [{ op: "blur", radius: 12 }]
            : [{ op: "pixelate", size: 12 }],
    },
  ],
});
