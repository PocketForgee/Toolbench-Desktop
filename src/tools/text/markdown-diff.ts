import type { CalcResult, ToolDef } from "../../core/types";
import { diff } from "../_lib/diff";

type Opt = { a: string; b: string };

/** Markdown split into blocks: paragraphs, headings, list items, fenced code kept whole. */
export function mdBlocks(md: string): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  let fence = "";
  const push = () => {
    if (cur.length) out.push(cur.join("\n"));
    cur = [];
  };
  for (const line of md.replace(/\r\n?/g, "\n").split("\n")) {
    if (fence) {
      cur.push(line);
      if (line.trim().startsWith(fence)) {
        fence = "";
        push();
      }
      continue;
    }
    const f = /^\s*(```|~~~)/.exec(line);
    if (f) {
      push();
      fence = f[1]!;
      cur.push(line);
      continue;
    }
    if (!line.trim()) push();
    else if (/^\s{0,3}(#{1,6}\s|[-*+]\s|\d+[.)]\s|>|\|)/.test(line) || /^\s{0,3}(-{3,}|\*{3,})\s*$/.test(line)) {
      push();
      cur.push(line);
      if (/^\s{0,3}#{1,6}\s/.test(line)) push();
    } else cur.push(line);
  }
  push();
  return out;
}

const words = (s: string) => s.match(/\s+|[^\s]+/g) ?? [];

/** Words of a changed block marked [-old-]{+new+}. */
export function wordDiff(a: string, b: string): string {
  return diff(words(a), words(b))
    .reduce<{ t: string; v: string }[]>((acc, op) => {
      const last = acc.at(-1);
      if (last && last.t === op.t) last.v += op.v;
      else acc.push({ ...op });
      return acc;
    }, [])
    .map((op) => (op.t === "=" ? op.v : op.t === "-" ? `[-${op.v}-]` : `{+${op.v}+}`))
    .join("");
}

const def: ToolDef<null, CalcResult, Opt> = {
  id: "markdown-diff",
  name: "Markdown Diff",
  category: "Text & writing",
  template: "calculator",
  keywords: ["markdown diff", "compare markdown", "readme changes", "document diff", "compare docs", "word diff"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Compares two Markdown documents block by block (headings, paragraphs, list items, code) and marks the changed words inside each edited block as [-removed-] and {+added+}.",
  options: {
    defaults: {
      a: "# Setup\n\nInstall with npm.\n\n- Node 20\n- Git",
      b: "# Setup\n\nInstall with pnpm, then run the build.\n\n- Node 22\n- Git\n- Rust",
    },
    fields: [
      { key: "a", label: "Original", type: "text", multiline: true },
      { key: "b", label: "Changed", type: "text", multiline: true },
    ],
  },
  async run(_, o) {
    const a = mdBlocks(typeof o.a === "string" ? o.a : "");
    const b = mdBlocks(typeof o.b === "string" ? o.b : "");
    const ops = diff(a, b);
    const rows: string[][] = [];
    let added = 0,
      removed = 0,
      edited = 0;
    for (let i = 0; i < ops.length;) {
      if (ops[i]!.t === "=") {
        i++;
        continue;
      }
      // A run of removals then additions: pair them up as edited blocks, the rest stand alone.
      const del: string[] = [];
      const ins: string[] = [];
      while (ops[i]?.t === "-") del.push(ops[i++]!.v);
      while (ops[i]?.t === "+") ins.push(ops[i++]!.v);
      for (let k = 0; k < Math.max(del.length, ins.length); k++) {
        if (k < del.length && k < ins.length) {
          rows.push(["Edited", wordDiff(del[k]!, ins[k]!)]);
          edited++;
        } else if (k < del.length) {
          rows.push(["Removed", del[k]!]);
          removed++;
        } else {
          rows.push(["Added", ins[k]!]);
          added++;
        }
      }
    }
    const total = added + removed + edited;
    return {
      primary: { label: "Changed blocks", value: total ? String(total) : "None, the documents match" },
      rows: [
        ["Edited", String(edited)],
        ["Added", String(added)],
        ["Removed", String(removed)],
        ["Blocks", `${a.length} → ${b.length}`],
      ],
      table: rows.length ? { caption: "Changes in order", head: ["Change", "Block"], rows } : undefined,
    };
  },
  examples: [
    {
      name: "an edited README",
      input: null,
      expect: (r) =>
        r.primary.value === "3" &&
        r.table!.rows[0]!.join("|") === "Edited|Install with [-npm.-]{+pnpm, then run the build.+}" &&
        r.table!.rows[1]!.join("|") === "Edited|- Node [-20-]{+22+}" &&
        r.table!.rows[2]!.join("|") === "Added|- Rust",
    },
    {
      name: "edge: identical",
      input: null,
      opts: { a: "Same", b: "Same" },
      expect: (r) => r.primary.value === "None, the documents match" && !r.table,
    },
    {
      name: "edge: code fences stay whole",
      input: null,
      opts: { a: "```\nx\n\ny\n```", b: "" },
      expect: (r) => r.table!.rows.length === 1 && r.table!.rows[0]![0] === "Removed",
    },
  ],
};
export default def;
