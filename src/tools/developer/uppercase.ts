import { caseTool } from "../_lib/case";

export default caseTool({
  id: "uppercase",
  name: "UPPERCASE",
  to: "upper",
  keywords: ["uppercase", "upper case", "capital letters", "all caps", "caps lock"],
  about: "All text to capital letters, in every script.",
  examples: [
    { name: "plain", input: "Hello world", expect: "HELLO WORLD" },
    { name: "edge: ß becomes SS", input: "Straße", expect: "STRASSE" },
    { name: "edge: lines kept", input: "a\nb", expect: "A\nB" },
  ],
});
