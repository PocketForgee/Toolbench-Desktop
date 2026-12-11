import type { ToolDef } from "../../core/types";
import { diff, unified, type Op } from "../_lib/diff";

type Opt = {
  other: string;
  by: "lines" | "words";
  context: "3" | "0" | "all";
  ignoreSpace: boolean;
  ignoreCase: boolean;
};

const def: ToolDef<string, string, Opt> = {
  id: "text-diff",
  name: "Text Diff",
  category: "Text & writing",
  template: "text",
  keywords: ["diff", "compare text", "text compare", "differences", "what changed", "unified diff"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Compares two versions of a text. Lines starting with − were removed, + were added; word mode marks [-old-]{+new+} inside sentences.",
  worker: true,
  options: {
    defaults: { other: "", by: "lines", context: "3", ignoreSpace: false, ignoreCase: false },
    fields: [
      {
        key: "other",
        label: "Changed version",
        type: "text",
        multiline: true,
        placeholder: "Paste the new text here",
        hint: "The box above is the original",
      },
      {
        key: "by",
        label: "Compare",
        type: "segmented",
        choices: [
          ["lines", "Lines"],
          ["words", "Words"],
        ],
      },
      {
        key: "context",
        label: "Unchanged lines shown",
        type: "segmented",
        choices: [
          ["3", "3 around changes"],
          ["0", "None"],
          ["all", "All"],
        ],
      },
      { key: "ignoreSpace", label: "Ignore spaces", type: "toggle" },
      { key: "ignoreCase", label: "Ignore capitals", type: "toggle" },
    ],
  },
  async run(text, o) {
    const other = typeof o.other === "string" ? o.other : "";
    if (!text && !other) return "";
    const key = (s: string) => {
      let k = o.ignoreSpace === true ? s.replace(/\s+/g, " ").trim() : s;
      if (o.ignoreCase === true) k = k.toLocaleLowerCase();
      return k;
    };
    if (o.by === "words") {
      // Words and the spaces between them are both tokens, so the text rebuilds exactly.
      const tok = (s: string) => s.match(/\s+|[\p{L}\p{M}\p{N}_'’-]+|[^\s\p{L}\p{M}\p{N}_]/gu) ?? [];
      const ops = diff(tok(text), tok(other), key);
      if (!ops.some((x) => x.t !== "=")) return "No differences.";
      let out = "";
      for (let i = 0; i < ops.length; i++) {
        const op = ops[i]!;
        if (op.t === "=") out += op.v;
        else {
          let j = i,
            del = "",
            add = "";
          for (; j < ops.length && ops[j]!.t !== "="; j++) {
            if (ops[j]!.t === "-") del += ops[j]!.v;
            else add += ops[j]!.v;
          }
          out += (del ? `[-${del}-]` : "") + (add ? `{+${add}+}` : "");
          i = j - 1;
        }
      }
      return out;
    }
    const lines = (s: string) => (s ? s.replace(/\r?\n$/, "").split(/\r?\n/) : []);
    const ops: Op[] = diff(lines(text), lines(other), key);
    const add = ops.filter((x) => x.t === "+").length,
      del = ops.filter((x) => x.t === "-").length;
    if (!add && !del) return "No differences.";
    const ctx = o.context === "0" ? 0 : o.context === "all" ? -1 : 3;
    return `${add} line${add === 1 ? "" : "s"} added, ${del} removed\n\n${unified(ops, ctx)}`;
  },
  examples: [
    {
      name: "a changed line",
      input: "milk\neggs\nbread\nbutter\n",
      opts: { other: "milk\neggs\nrye bread\nbutter\njam\n" },
      expect: "2 lines added, 1 removed\n\n@@ -1,4 +1,5 @@\n milk\n eggs\n-bread\n+rye bread\n butter\n+jam",
    },
    {
      name: "edge: word changes inline",
      input: "The quick brown fox.",
      opts: { other: "The slow brown fox!", by: "words" },
      expect: "The [-quick-]{+slow+} brown fox[-.-]{+!+}",
    },
    {
      name: "edge: same apart from spaces and case",
      input: "Hello  World",
      opts: { other: "hello world", ignoreSpace: true, ignoreCase: true },
      expect: "No differences.",
    },
    {
      name: "edge: everything new",
      input: "",
      opts: { other: "a\nb", context: "0" },
      expect: "2 lines added, 0 removed\n\n@@ -0,0 +1,2 @@\n+a\n+b",
    },
  ],
};
export default def;
