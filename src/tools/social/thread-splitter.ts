import type { ToolDef } from "../../core/types";
import { NETWORKS } from "../_lib/social";

type Opt = { network: "x" | "threads" | "bluesky" | "mastodon"; numbers: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "thread-splitter",
  name: "Thread Splitter",
  category: "Social",
  template: "text",
  keywords: ["thread maker", "split tweet", "twitter thread", "threads post", "bluesky thread", "long post splitter"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Splits long text into a thread that fits each post, breaking between paragraphs or sentences rather than mid-word, and numbers the posts 1/5, 2/5… Counted the way the network counts.",
  options: {
    defaults: { network: "x", numbers: true },
    fields: [
      {
        key: "network",
        label: "For",
        type: "segmented",
        choices: [
          ["x", "X (280)"],
          ["threads", "Threads (500)"],
          ["bluesky", "Bluesky (300)"],
          ["mastodon", "Mastodon (500)"],
        ],
      },
      { key: "numbers", label: "Number the posts (1/5)", type: "toggle" },
    ],
  },
  async run(text, o) {
    const net = NETWORKS.find((n) => n.id === o.network) ?? NETWORKS[0]!;
    const t = text.trim();
    if (!t) return "";
    // Leave room for " 99/99" when numbering.
    const room = net.limit - (o.numbers === false ? 0 : 6);
    // Units from big to small: paragraphs, sentences, words, then characters for a monster word.
    const units = t.split(/\n\s*\n/).flatMap((p) => p.split(/(?<=[.!?…])\s+/));
    const posts: string[] = [];
    let cur = "";
    const push = (piece: string, glue: string) => {
      if (!cur) cur = piece;
      else if (net.count(cur + glue + piece) <= room) cur += glue + piece;
      else {
        posts.push(cur);
        cur = piece;
      }
    };
    for (const u of units) {
      if (net.count(u) <= room) push(u, " ");
      else
        for (const w of u.split(/\s+/)) {
          if (net.count(w) <= room) push(w, " ");
          else for (const ch of w) push(ch, "");
        }
    }
    if (cur) posts.push(cur);
    if (posts.length === 1 || o.numbers === false) return posts.join("\n\n———\n\n");
    return posts.map((p, i) => `${p} ${i + 1}/${posts.length}`).join("\n\n———\n\n");
  },
  examples: [
    {
      name: "a long post for X",
      input: `${"This is a sentence that has some words. ".repeat(8)}Last one!`,
      expect: (s) => s.split("\n\n———\n\n").length === 2 && s.includes(" 1/2") && s.endsWith("Last one! 2/2"),
    },
    { name: "edge: short text stays one post", input: "Hello world", expect: "Hello world" },
    {
      name: "edge: one giant word is cut",
      input: "x".repeat(600),
      opts: { network: "threads", numbers: false },
      expect: `${"x".repeat(500)}\n\n———\n\n${"x".repeat(100)}`,
    },
  ],
};
export default def;
