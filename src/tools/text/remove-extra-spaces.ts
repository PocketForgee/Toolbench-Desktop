import type { ToolDef } from "../../core/types";
import { lineOp } from "../_lib/lines";

type Opt = { tabs: boolean; punctuation: boolean; joinLines: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "remove-extra-spaces",
  name: "Remove Extra Spaces",
  category: "Text & writing",
  template: "text",
  keywords: ["extra spaces", "double spaces", "multiple spaces", "clean text", "normalize spaces"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Squeezes runs of spaces into one, trims line ends and fixes spaces before commas and full stops.",
  options: {
    defaults: { tabs: true, punctuation: true, joinLines: false },
    fields: [
      { key: "tabs", label: "Tabs count as spaces", type: "toggle" },
      { key: "punctuation", label: "No space before , . ; : ! ?", type: "toggle" },
      { key: "joinLines", label: "Join lines into one paragraph", type: "toggle", hint: "For text copied from a PDF" },
    ],
  },
  async run(text, o) {
    const run = o.tabs === false ? /[ \u00a0]{2,}/g : /[ \t\u00a0]{2,}|\t/g;
    let out = text;
    // PDF copies break lines mid-sentence: join them, but keep blank-line paragraph breaks.
    if (o.joinLines === true) out = out.replace(/(\S)[ \t]*\r?\n(?=[ \t]*\S)/g, "$1 ");
    return lineOp(out, (lines) =>
      lines.map((l) => {
        let s = l.replace(run, " ").trim();
        if (o.punctuation !== false) s = s.replace(/ +([,.;:!?])(?=\s|$)/g, "$1");
        return s;
      }),
    );
  },
  examples: [
    { name: "squeeze spaces", input: "This  is   a\ttest .  Ok ?\n", expect: "This is a test. Ok?\n" },
    {
      name: "edge: join PDF lines, keep paragraphs",
      input: "The quick brown\nfox jumps.\n\nNew  para\ngoes here.",
      opts: { joinLines: true },
      expect: "The quick brown fox jumps.\n\nNew para goes here.",
    },
    {
      name: "edge: decimals and times untouched",
      input: "Pi is 3.14 and it's 10 :30",
      opts: { punctuation: true },
      expect: "Pi is 3.14 and it's 10 :30",
    },
  ],
};
export default def;
