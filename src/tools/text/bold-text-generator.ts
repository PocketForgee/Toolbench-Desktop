import { styleTool } from "../_lib/fancy";

export default styleTool({
  id: "bold-text-generator",
  name: "Bold Text Generator",
  keywords: ["bold text", "bold font", "bold letters", "linkedin bold", "instagram bold", "unicode bold"],
  about: "Bold letters that stay bold when pasted where formatting isn't allowed, such as LinkedIn posts and bios.",
  styles: ["bold", "sansBold", "boldItalic", "sansBoldItalic", "boldScript", "boldFraktur"],
  examples: [
    { name: "serif bold", input: "Big news 2026", expect: "𝐁𝐢𝐠 𝐧𝐞𝐰𝐬 𝟐𝟎𝟐𝟔" },
    {
      name: "edge: sans bold keeps emoji and accents",
      input: "Café 🎉",
      opts: { style: "sansBold" },
      expect: "𝗖𝗮𝗳é 🎉",
    },
    { name: "edge: unknown style falls back", input: "a", opts: { style: "__proto__" }, expect: "𝐚" },
  ],
});
