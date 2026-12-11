import type { ToolDef } from "../../core/types";

type Opt = { blank: "braille" | "none"; spacing: boolean; sentences: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "line-break-formatter",
  name: "Line Break Formatter",
  category: "Social",
  template: "text",
  keywords: [
    "line breaks",
    "instagram line break",
    "linkedin spacing",
    "paragraph spacing",
    "blank line",
    "invisible character",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Keeps your paragraphs apart when you paste into Instagram, LinkedIn or a bio. Empty lines get an invisible character the apps don't strip, and trailing spaces that break lines are removed.",
  options: {
    defaults: { blank: "braille", spacing: false, sentences: false },
    fields: [
      {
        key: "blank",
        label: "Empty lines",
        type: "segmented",
        choices: [
          ["braille", "Keep (invisible character)"],
          ["none", "Leave empty"],
        ],
      },
      { key: "spacing", label: "Add a blank line between every line", type: "toggle" },
      { key: "sentences", label: "Start each sentence on a new line", type: "toggle" },
    ],
  },
  async run(text, o) {
    let lines = text
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((l) => l.replace(/[ \t\u00a0]+$/, ""));
    if (o.sentences === true) lines = lines.flatMap((l) => l.split(/(?<=[.!?…])\s+(?=[\p{Lu}\p{N}"“(])/u));
    if (o.spacing === true) lines = lines.filter((l) => l.trim()).flatMap((l, i) => (i ? ["", l] : [l]));
    // U+2800 (braille blank) is the empty-looking character the apps don't treat as whitespace.
    const blank = o.blank === "none" ? "" : "\u2800";
    return lines
      .map((l) => (l.trim() ? l : blank))
      .join("\n")
      .replace(/^(\u2800\n)+|(\n\u2800)+$/g, "");
  },
  examples: [
    {
      name: "a caption",
      input: "Big news!  \n\nWe launched.\n\n\nLink in bio",
      expect: "Big news!\n\u2800\nWe launched.\n\u2800\n\u2800\nLink in bio",
    },
    {
      name: "edge: sentences spaced out",
      input: "One. Two? Three",
      opts: { sentences: true, spacing: true },
      expect: "One.\n\u2800\nTwo?\n\u2800\nThree",
    },
    { name: "edge: plain empty lines", input: "a\n\nb", opts: { blank: "none" }, expect: "a\n\nb" },
  ],
};
export default def;
