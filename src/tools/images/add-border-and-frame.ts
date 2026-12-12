import { FORMAT_FIELD, hex6, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { size: number; color: string; radius: number; format: OutFormat };

export default imageTool<Opt>({
  id: "add-border-and-frame",
  name: "Add Border & Frame",
  keywords: ["add border to photo", "photo frame", "white border", "picture border"],
  about: "Put an even border of any colour around pictures, sized to the photo so a batch matches.",
  suffix: "-border",
  options: {
    defaults: { size: 5, color: "#ffffff", radius: 0, format: "same" },
    fields: [
      { key: "size", label: "Border width", type: "slider", min: 1, max: 30 },
      { key: "color", label: "Colour", type: "color" },
      { key: "radius", label: "Round the corners", type: "slider", min: 0, max: 20 },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [
    { op: "border", size: o.size, color: hex6(o.color, "Border colour") },
    ...(o.radius ? [{ op: "round", radius: o.radius }] : []),
  ],
});
