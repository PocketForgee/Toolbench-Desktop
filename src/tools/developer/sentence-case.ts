import { caseTool } from "../_lib/case";

export default caseTool({
  id: "sentence-case",
  name: "Sentence case",
  to: "sentence",
  keywords: ["sentence case", "capitalize first letter", "normal case", "fix caps lock", "lowercase sentence"],
  about: "Lower case with a capital at the start of each sentence. Fixes text typed with caps lock on.",
  examples: [
    { name: "caps lock text", input: "THIS IS LOUD. VERY LOUD! IS IT?", expect: "This is loud. Very loud! Is it?" },
    {
      name: "edge: I stays a capital",
      input: "i think i'm done.\nnew line here",
      expect: "I think I'm done.\nNew line here",
    },
    { name: "edge: leading spaces", input: "  hello there", expect: "  Hello there" },
  ],
});
