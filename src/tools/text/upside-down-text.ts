import type { ToolDef } from "../../core/types";
import { flip } from "../_lib/fancy";

const def: ToolDef<string, string> = {
  id: "upside-down-text",
  name: "Upside Down Text",
  category: "Text & writing",
  template: "text",
  keywords: ["upside down text", "flip text", "rotate text", "turned text", "australian text"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Turns text 180° with look-alike letters (ɥǝllo). Paste flipped text back in to turn it the right way up.",
  async run(text) {
    return flip(text);
  },
  examples: [
    { name: "a phrase", input: "Hello, world!", expect: "¡plɹoʍ 'ollǝH" },
    { name: "edge: flipping twice gives it back", input: "¡plɹoʍ 'ollǝH", expect: "Hello, world!" },
    { name: "edge: emoji stay whole", input: "hi 👍🏽", expect: "👍🏽 ᴉɥ" },
  ],
};
export default def;
