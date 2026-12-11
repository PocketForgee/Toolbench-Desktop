import { styleTool } from "../_lib/fancy";

export default styleTool({
  id: "italic-text-generator",
  name: "Italic Text Generator",
  keywords: ["italic text", "italic font", "slanted text", "unicode italic", "italics for instagram"],
  about: "Italic letters made of Unicode characters, so they stay slanted in bios, posts and names.",
  styles: ["italic", "sansItalic", "boldItalic", "sansBoldItalic"],
  examples: [
    { name: "serif italic", input: "the hour", expect: "𝑡ℎ𝑒 ℎ𝑜𝑢𝑟" },
    { name: "edge: sans italic", input: "Note", opts: { style: "sansItalic" }, expect: "𝘕𝘰𝘵𝘦" },
    { name: "edge: digits have no italic form", input: "x1", expect: "𝑥1" },
  ],
});
