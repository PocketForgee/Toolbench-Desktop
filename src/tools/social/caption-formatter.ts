import type { ToolDef } from "../../core/types";

type Opt = { tagsToEnd: boolean; divider: boolean; tidy: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "caption-formatter",
  name: "Caption Formatter",
  category: "Social",
  template: "text",
  keywords: ["instagram caption", "caption formatter", "format caption", "hashtags at end", "caption spacing"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Gets a caption ready to paste: paragraphs kept apart with an invisible character, hashtags gathered at the end (behind dots, so they sit below the fold), and stray spaces removed. Warns past 30 hashtags or 2,200 characters.",
  options: {
    defaults: { tagsToEnd: true, divider: true, tidy: true },
    fields: [
      { key: "tagsToEnd", label: "Move hashtags to the end", type: "toggle" },
      { key: "divider", label: "Dots before the hashtags", type: "toggle" },
      { key: "tidy", label: "One space between words", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    let body = text.replace(/\r\n?/g, "\n");
    let tags: string[] = [];
    if (o.tagsToEnd !== false) {
      tags = [...new Set(body.match(/(?<![\p{L}\p{N}_&/#])#[\p{L}\p{M}\p{N}_]+/gu) ?? [])];
      body = body.replace(/(?<![\p{L}\p{N}_&/#])#[\p{L}\p{M}\p{N}_]+/gu, "");
    }
    if (o.tidy !== false) body = body.replace(/[^\S\n]+/g, " ");
    let lines = body.split("\n").map((l) => l.trim());
    while (lines.length && !lines.at(-1)) lines.pop();
    while (lines.length && !lines[0]) lines.shift();
    lines = lines.map((l) => l || "\u2800");
    let out = lines.join("\n");
    if (tags.length) out += (o.divider !== false ? "\n.\n.\n.\n" : "\n\u2800\n") + tags.join(" ");
    const warns = [
      tags.length > 30 ? `\n\n(${tags.length} hashtags: Instagram allows 30)` : "",
      [...out].length > 2200 ? `\n\n(${[...out].length} characters: Instagram allows 2,200)` : "",
    ].join("");
    return out + warns;
  },
  examples: [
    {
      name: "a caption with tags inline",
      input: "Sunday in  #Goa 🌊\n\n\nCold coffee and #sunset light. #travel #goa",
      expect: "Sunday in 🌊\n\u2800\n\u2800\nCold coffee and light.\n.\n.\n.\n#Goa #sunset #travel #goa",
    },
    {
      name: "edge: tags left in place",
      input: "Hi #there\n\nBye",
      opts: { tagsToEnd: false },
      expect: "Hi #there\n\u2800\nBye",
    },
    {
      name: "edge: links with # stay",
      input: "see x.io/#top now #a",
      opts: { divider: false },
      expect: "see x.io/#top now\n\u2800\n#a",
    },
  ],
};
export default def;
