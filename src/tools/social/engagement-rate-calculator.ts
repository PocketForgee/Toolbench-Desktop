import { fmtInt } from "../../core/format";
import { ToolError, type CalcResult, type ToolDef } from "../../core/types";

type Opt = {
  by: "followers" | "reach" | "impressions";
  base: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  posts: number;
};

const pct = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;

const def: ToolDef<null, CalcResult, Opt> = {
  id: "engagement-rate-calculator",
  name: "Engagement Rate Calculator",
  category: "Social",
  template: "calculator",
  keywords: [
    "engagement rate",
    "instagram engagement",
    "influencer rate",
    "er calculator",
    "likes per follower",
    "reach rate",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Engagement rate = (likes + comments + shares + saves) ÷ followers, reach or impressions, averaged over the posts you add up. Say which base you used when you compare numbers.",
  options: {
    defaults: { by: "followers", base: 12000, likes: 4200, comments: 310, shares: 95, saves: 180, posts: 10 },
    fields: [
      {
        key: "by",
        label: "Divide by",
        type: "segmented",
        choices: [
          ["followers", "Followers"],
          ["reach", "Reach"],
          ["impressions", "Impressions"],
        ],
      },
      { key: "base", label: "Followers, or total reach / impressions", type: "number", min: 1 },
      { key: "likes", label: "Likes (all posts)", type: "number", min: 0 },
      { key: "comments", label: "Comments", type: "number", min: 0 },
      { key: "shares", label: "Shares", type: "number", min: 0 },
      { key: "saves", label: "Saves", type: "number", min: 0 },
      { key: "posts", label: "Posts counted", type: "number", min: 1, step: 1 },
    ],
  },
  async run(_, o) {
    if (!(o.base > 0))
      throw new ToolError(
        `Enter the number of ${o.by === "reach" ? "people reached" : o.by === "impressions" ? "impressions" : "followers"}, above 0.`,
      );
    const parts = [o.likes, o.comments, o.shares, o.saves];
    if (parts.some((n) => !(n >= 0))) throw new ToolError("Likes, comments, shares and saves must be 0 or more.");
    const posts = Math.round(o.posts);
    if (!(posts >= 1)) throw new ToolError("Count at least 1 post.");
    const total = parts.reduce((a, b) => a + b, 0);
    // Followers is a per-post base; reach and impressions are already totals over the posts.
    const rate = o.by === "followers" ? (100 * total) / posts / o.base : (100 * total) / o.base;
    return {
      primary: { label: `engagement per post, by ${o.by}`, value: pct(rate) },
      rows: [
        ["Interactions", fmtInt(total)],
        ["Per post", fmtInt(total / posts)],
        ["Comments per 100 likes", o.likes > 0 ? ((100 * o.comments) / o.likes).toFixed(1) : "—"],
      ],
    };
  },
  examples: [
    {
      name: "10 posts, 12k followers",
      input: null,
      expect: (o) => o.primary.value === "3.99%" && o.rows![1]![1] === "479",
    },
    {
      name: "edge: by reach",
      input: null,
      opts: { by: "reach", base: 50000, likes: 900, comments: 50, shares: 30, saves: 20, posts: 1 },
      expect: (o) => o.primary.value === "2%",
    },
    { name: "invalid: no followers", input: null, opts: { base: 0 }, error: "followers" },
  ],
};
export default def;
