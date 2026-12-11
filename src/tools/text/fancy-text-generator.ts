import type { Stat, ToolDef } from "../../core/types";
import { flip, STYLES, stylize, type StyleId } from "../_lib/fancy";

const def: ToolDef<string, Stat[]> = {
  id: "fancy-text-generator",
  name: "Fancy Text Generator",
  category: "Text & writing",
  template: "text",
  keywords: [
    "fancy text",
    "font generator",
    "instagram fonts",
    "cool text",
    "stylish text",
    "unicode fonts",
    "bio fonts",
  ],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Your text in 20 Unicode styles that paste anywhere (bios, posts, names). Tap one to copy. Screen readers may spell these out letter by letter.",
  async run(text) {
    if (!text.trim()) return [];
    return [
      ...Object.entries(STYLES).map(([id, s]) => ({ label: s.label, value: stylize(text, id as StyleId) })),
      { label: "Upside down", value: flip(text) },
    ];
  },
  examples: [
    {
      name: "a name",
      input: "Ana 7",
      expect: (o) => o[0]!.value === "𝐀𝐧𝐚 𝟕" && o.find((s) => s.label === "Script")!.value === "𝒜𝓃𝒶 7",
    },
    {
      name: "edge: letters Unicode moved elsewhere",
      input: "Hello",
      expect: (o) => o.find((s) => s.label === "Gothic")!.value === "ℌ𝔢𝔩𝔩𝔬" && o.at(-1)!.value === "ollǝH",
    },
    { name: "edge: empty", input: "  ", expect: [] },
  ],
};
export default def;
