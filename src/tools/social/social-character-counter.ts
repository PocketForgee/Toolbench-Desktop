import { fmtInt } from "../../core/format";
import type { Stat, ToolDef } from "../../core/types";
import { NETWORKS } from "../_lib/social";

const def: ToolDef<string, Stat[]> = {
  id: "social-character-counter",
  name: "Social Character Counter",
  category: "Social",
  template: "text",
  keywords: [
    "character limit",
    "tweet length",
    "twitter counter",
    "caption length",
    "linkedin character limit",
    "post length",
  ],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "How long your post is on each network, counted their way: on X, links count as 23 and emoji and CJK as 2. Shows what's left or how far over you are.",
  async run(text) {
    return NETWORKS.map((n) => {
      const used = n.count(text);
      const left = n.limit - used;
      return {
        label: `${n.name} (${fmtInt(n.limit)})`,
        value: left >= 0 ? `${fmtInt(used)} · ${fmtInt(left)} left` : `${fmtInt(used)} · over by ${fmtInt(-left)}`,
      };
    });
  },
  examples: [
    {
      name: "a post with a link and emoji",
      input: "Launch day 🚀 https://example.com/a-very-long-path-that-would-be-longer-than-23 café",
      // X: "Launch day " 11 + 🚀 2 + " " 1 + link 23 + " café" 5 = 42
      expect: (o) =>
        o[0]!.value === "42 · 238 left" && o[2]!.value === "83 · 217 left" && o[3]!.value === "41 · 459 left",
    },
    {
      name: "edge: CJK counts double on X",
      input: "日本語",
      expect: (o) => o[0]!.value === "6 · 274 left" && o[1]!.value === "3 · 497 left",
    },
    {
      name: "edge: over the limit",
      input: "a".repeat(101),
      expect: (o) => o.find((s) => s.label.startsWith("YouTube title"))!.value === "101 · over by 1",
    },
  ],
};
export default def;
