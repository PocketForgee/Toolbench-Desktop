import { fmtInt } from "../../core/format";
import type { Stat, ToolDef } from "../../core/types";
import { int } from "../_lib/random";
import { wordList } from "../_lib/textstats";

type Opt = { wpm: number; images: number };

// 238 wpm: Brysbaert (2019), silent reading of English non-fiction. 130 wpm: a typical talk.
const fmt = (min: number) => {
  const s = Math.round(min * 60);
  if (s < 60) return `${s} sec`;
  const h = Math.floor(s / 3600),
    m = Math.round((s % 3600) / 60);
  return h ? `${h} h ${m} min` : `${Math.round(s / 60)} min`;
};

const def: ToolDef<string, Stat[], Opt> = {
  id: "reading-time",
  name: "Reading Time",
  category: "Text & writing",
  template: "text",
  keywords: ["reading time", "read time", "minutes to read", "speaking time", "speech length", "words per minute"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about: 'How long a text takes to read silently and to say aloud. Blog "5 min read" labels use the reading figure.',
  options: {
    defaults: { wpm: 238, images: 0 },
    fields: [
      { key: "wpm", label: "Reading speed", type: "slider", min: 100, max: 500, ends: ["100 wpm", "500 wpm"] },
      { key: "images", label: "Images in the post", type: "number", min: 0, max: 100 },
    ],
  },
  async run(text, o) {
    const words = wordList(text).length;
    const wpm = int(o.wpm, 100, 500, 238);
    // Medium's rule: 12 s for the first image, 1 s less for each next one, never below 3 s.
    let img = 0;
    for (let i = 0; i < int(o.images, 0, 100, 0); i++) img += Math.max(3, 12 - i);
    return [
      { label: "Reading", value: fmt(words / wpm + img / 60) },
      { label: "Speaking aloud", value: fmt(words / 130) },
      { label: "Words", value: fmtInt(words) },
      { label: "Label", value: `${Math.max(1, Math.ceil(words / wpm + img / 60))} min read` },
    ];
  },
  examples: [
    {
      name: "a 476-word post",
      input: "word ".repeat(476),
      expect: (o) => o[0]!.value === "2 min" && o[3]!.value === "2 min read" && o[1]!.value === "4 min",
    },
    {
      name: "edge: short text in seconds",
      input: "Just a few words here.",
      expect: (o) => o[0]!.value === "1 sec" && o[3]!.value === "1 min read",
    },
    {
      name: "edge: images add time",
      input: "word ".repeat(238),
      opts: { images: 3 },
      expect: (o) => o[0]!.value === "2 min",
    },
  ],
};
export default def;
