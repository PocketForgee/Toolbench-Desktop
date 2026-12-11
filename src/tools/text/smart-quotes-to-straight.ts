import type { ToolDef } from "../../core/types";

type Opt = { to: "straight" | "smart"; dashes: boolean };

/** Curly quotes the way typesetters place them: opening after a space or bracket, closing elsewhere. */
function smarten(s: string, dashes: boolean) {
  let t = s
    .replace(/(^|[\s([{\u2014\u2013-])"/gu, "$1“")
    .replace(/"/g, "”")
    .replace(/(^|[\s([{\u2014\u2013-])'(?=\S)/gu, "$1‘")
    .replace(/'/g, "’");
  if (dashes)
    t = t
      .replace(/ -- | - /g, " – ")
      .replace(/--/g, "—")
      .replace(/\.\.\./g, "…");
  return t;
}

function straighten(s: string, dashes: boolean) {
  let t = s.replace(/[‘’‚‛′`´]/g, "'").replace(/[“”„‟″«»]/g, '"');
  if (dashes) t = t.replace(/—/g, "--").replace(/[–‒−]/g, "-").replace(/…/g, "...");
  return t;
}

const def: ToolDef<string, string, Opt> = {
  id: "smart-quotes-to-straight",
  name: "Smart Quotes to Straight",
  category: "Text & writing",
  template: "text",
  keywords: [
    "smart quotes",
    "curly quotes",
    "straight quotes",
    "fix quotes",
    "apostrophes",
    "typographer quotes",
    "em dash",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turns “curly” quotes and ’ into plain \" and ' for code, CSV and forms, or the other way for print. Dashes and … can follow along.",
  options: {
    defaults: { to: "straight", dashes: true },
    fields: [
      {
        key: "to",
        label: "Make quotes",
        type: "segmented",
        choices: [
          ["straight", "Straight \" '"],
          ["smart", "Curly “ ’"],
        ],
      },
      { key: "dashes", label: "Also dashes and …", type: "toggle" },
    ],
  },
  async run(text, o) {
    return o.to === "smart" ? smarten(text, o.dashes !== false) : straighten(text, o.dashes !== false);
  },
  examples: [
    {
      name: "pasted from a word processor",
      input: "“It’s done,” she said — finally…",
      expect: '"It\'s done," she said -- finally...',
    },
    {
      name: "edge: to curly",
      input: "\"Don't,\" he said - 'now'...",
      opts: { to: "smart" },
      expect: "“Don’t,” he said – ‘now’…",
    },
    { name: "edge: dashes left alone", input: "a–b “c”", opts: { dashes: false }, expect: 'a–b "c"' },
  ],
};
export default def;
