import { caseTool } from "../_lib/case";

export default caseTool({
  id: "lowercase",
  name: "lowercase",
  to: "lower",
  keywords: ["lowercase", "lower case", "small letters", "convert to lower", "caps off"],
  about: "All text to small letters, in every script.",
  examples: [
    { name: "plain", input: "Hello WORLD", expect: "hello world" },
    { name: "edge: Greek final sigma", input: "ΟΔΟΣ", expect: "οδος" },
    { name: "edge: accents kept", input: "ÉCOLE ÜBER", expect: "école über" },
  ],
});
