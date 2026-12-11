import type { ToolDef } from "../../core/types";
import { plain } from "../_lib/fancy";

const def: ToolDef<string, string> = {
  id: "fancy-text-to-plain-text",
  name: "Fancy Text to Plain Text",
  category: "Text & writing",
  template: "text",
  keywords: [
    "fancy text to normal",
    "remove fancy font",
    "unicode to plain",
    "normalize text",
    "unfancy",
    "searchable text",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turns 𝐛𝐨𝐥𝐝, 𝓈𝒸𝓇𝒾𝓅𝓉, ⓑⓤⓑⓑⓛⓔ, ᴄᴀᴘꜱ and ｗｉｄｅ letters back into normal text that search, screen readers and spell check understand.",
  async run(text) {
    return plain(text);
  },
  examples: [
    { name: "mixed styles", input: "𝐁𝐢𝐠 𝓷𝓮𝔀𝓼 ⓣⓞⓓⓐⓨ ｆｒｅｅ", expect: "Big news today free" },
    { name: "edge: small caps, struck and black bubbles", input: "ᴛᴇxᴛ o̶l̶d̶ 🅞🅚", expect: "text old OK" },
    { name: "edge: plain text and accents stay", input: "Café déjà vu", expect: "Café déjà vu" },
  ],
};
export default def;
