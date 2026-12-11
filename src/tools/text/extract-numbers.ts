import { extractTool } from "../_lib/extract";

// 1,234.56 · −7 · 3.5% · 1e6 · .5 — but not the digits inside words like "mp3".
const NUM = /(?<![\p{L}\p{N}_.])[-−+]?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?(?:[eE][-+]?\d+)?%?(?![\p{L}_])/gu;

export default extractTool({
  id: "extract-numbers",
  name: "Extract Numbers",
  keywords: ["extract numbers", "find numbers", "number extractor", "get digits", "pull figures"],
  about: "Every number in a text: whole, decimal, negative, with thousands commas or a % sign. One per line.",
  find: (text) => Array.from(text.matchAll(NUM), (m) => m[0].replace("−", "-")).filter((n) => /\d/.test(n)),
  examples: [
    {
      name: "figures in a report",
      input: "Sales rose 12.5% to $1,204,300 in Q3; costs fell -40 (was 1e3).",
      expect: "12.5%\n1,204,300\n-40\n1e3",
    },
    { name: "edge: digits inside words skipped", input: "mp3 player, COVID-19 and 3 cats", expect: "19\n3" },
    {
      name: "edge: repeats kept, sorted naturally",
      input: "10 9 10 100",
      opts: { unique: false, sort: true },
      expect: "9\n10\n10\n100",
    },
  ],
});
