import { styleTool } from "../_lib/fancy";

export default styleTool({
  id: "strikethrough-text",
  name: "Strikethrough Text",
  keywords: ["strikethrough", "crossed out text", "strike text", "underline text", "line through"],
  about:
    "Crossed-out, underlined or slashed text made with combining marks, so it shows where formatting can't be used.",
  styles: ["strike", "underline", "slash"],
  examples: [
    { name: "struck out", input: "old price", expect: "o̶l̶d̶ p̶r̶i̶c̶e̶" },
    { name: "edge: underline", input: "ab", opts: { style: "underline" }, expect: "a̲b̲" },
    { name: "edge: line breaks stay clean", input: "a\nb", expect: "a̶\nb̶" },
  ],
});
