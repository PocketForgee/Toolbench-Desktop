import type { ToolDef } from "../../core/types";
import { int } from "../_lib/random";

type Opt = { style: "camel" | "lower"; max: number; sep: "space" | "line" };

const def: ToolDef<string, string, Opt> = {
  id: "hashtag-formatter",
  name: "Hashtag Formatter",
  category: "Social",
  template: "text",
  keywords: [
    "hashtag generator",
    "make hashtags",
    "hashtag formatter",
    "camelcase hashtags",
    "instagram hashtags",
    "accessible hashtags",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turns a list of words or phrases into clean hashtags: punctuation dropped, repeats removed, #CapitalisedWords so screen readers can read them. Instagram allows 30.",
  options: {
    defaults: { style: "camel", max: 30, sep: "space" },
    fields: [
      {
        key: "style",
        label: "Style",
        type: "segmented",
        choices: [
          ["camel", "#TravelTips"],
          ["lower", "#traveltips"],
        ],
      },
      { key: "max", label: "At most", type: "slider", min: 1, max: 30, ends: ["1", "30"] },
      {
        key: "sep",
        label: "Between tags",
        type: "segmented",
        choices: [
          ["space", "Space"],
          ["line", "New line"],
        ],
      },
    ],
  },
  async run(text, o) {
    const seen = new Set<string>();
    const tags: string[] = [];
    for (const phrase of text.split(/[,\n;]+|(?=#)/)) {
      const words = phrase.match(/[\p{L}\p{M}\p{N}]+/gu);
      if (!words) continue;
      const tag =
        o.style === "lower"
          ? words.join("").toLocaleLowerCase()
          : words
              .map((w) => (w === w.toLocaleUpperCase() && w.length > 1 ? w : w[0]!.toLocaleUpperCase() + w.slice(1)))
              .join("");
      // A hashtag that is only digits doesn't link on any network.
      if (/^\d+$/.test(tag) || seen.has(tag.toLocaleLowerCase())) continue;
      seen.add(tag.toLocaleLowerCase());
      tags.push("#" + tag);
    }
    return tags.slice(0, int(o.max, 1, 30, 30)).join(o.sep === "line" ? "\n" : " ");
  },
  examples: [
    {
      name: "phrases",
      input: "travel tips, Goa beaches; #sunset, street food!, travel tips, 2026",
      expect: "#TravelTips #GoaBeaches #Sunset #StreetFood",
    },
    {
      name: "edge: lower case, one per line, max 2",
      input: "NASA photos, dark sky, extra",
      opts: { style: "lower", max: 2, sep: "line" },
      expect: "#nasaphotos\n#darksky",
    },
    { name: "edge: keeps acronyms and other scripts", input: "AI art, दिवाली", expect: "#AIArt #दिवाली" },
  ],
};
export default def;
