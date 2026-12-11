import { styleTool } from "../_lib/fancy";

export default styleTool({
  id: "cursive-text-generator",
  name: "Cursive Text Generator",
  keywords: ["cursive text", "script font", "handwriting font", "calligraphy text", "fancy cursive"],
  about: "Script and calligraphy letters from Unicode, for names, captions and invitations that paste anywhere.",
  styles: ["script", "boldScript"],
  examples: [
    { name: "script", input: "Love, Mira", expect: "ℒℴ𝓋ℯ, ℳ𝒾𝓇𝒶" },
    { name: "edge: bold script", input: "Bea", opts: { style: "boldScript" }, expect: "𝓑𝓮𝓪" },
    { name: "edge: non-Latin passes through", input: "नमस्ते a", expect: "नमस्ते 𝒶" },
  ],
});
