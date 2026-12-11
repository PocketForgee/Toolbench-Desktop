import { styleTool } from "../_lib/fancy";

export default styleTool({
  id: "bubble-text",
  name: "Bubble Text",
  keywords: ["bubble text", "circle letters", "circled text", "bubble font", "enclosed letters"],
  about: "Letters and numbers in circles or squares: Ⓐⓑⓒ, 🅐🅑🅒, 🄰🄱🄲. The filled and square styles have capitals only.",
  styles: ["bubble", "blackBubble", "squares"],
  examples: [
    { name: "circles", input: "Hi 10", expect: "Ⓗⓘ ①⓪" },
    {
      name: "edge: filled circles turn letters to capitals",
      input: "ok!",
      opts: { style: "blackBubble" },
      expect: "🅞🅚!",
    },
    { name: "edge: squares", input: "SOS", opts: { style: "squares" }, expect: "🅂🄾🅂" },
  ],
});
