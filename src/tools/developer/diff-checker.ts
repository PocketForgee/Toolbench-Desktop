import type { CalcResult, ToolDef } from "../../core/types";
import { diff } from "../_lib/diff";

type Opt = { a: string; b: string; ignoreSpace: boolean; ignoreCase: boolean };

const SHOWN = 500;

const def: ToolDef<null, CalcResult, Opt> = {
  id: "diff-checker",
  name: "Diff Checker",
  category: "Developer",
  template: "calculator",
  keywords: ["diff checker", "compare files", "compare code", "find differences", "line diff", "what changed"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Compares two pieces of text or code line by line: how similar they are, and each removed (−) and added (+) line with its line number.",
  options: {
    defaults: {
      a: "server:\n  port: 8080\n  host: 0.0.0.0\nlog: info",
      b: "server:\n  port: 9090\n  host: 0.0.0.0\nlog: debug\ncache: true",
      ignoreSpace: false,
      ignoreCase: false,
    },
    fields: [
      { key: "a", label: "Original", type: "text", multiline: true },
      { key: "b", label: "Changed", type: "text", multiline: true },
      { key: "ignoreSpace", label: "Ignore spaces", type: "toggle" },
      { key: "ignoreCase", label: "Ignore capitals", type: "toggle" },
    ],
  },
  async run(_, o) {
    const split = (v: unknown) => (typeof v === "string" && v !== "" ? v.replace(/\r\n?/g, "\n").split("\n") : []);
    const a = split(o.a);
    const b = split(o.b);
    const key = (s: string) => {
      const k = o.ignoreSpace === true ? s.replace(/\s+/g, " ").trim() : s;
      return o.ignoreCase === true ? k.toLocaleLowerCase() : k;
    };
    const ops = diff(a, b, key);
    let la = 0;
    let lb = 0;
    let same = 0;
    const rows: string[][] = [];
    for (const op of ops) {
      if (op.t === "=") {
        la++;
        lb++;
        same++;
      } else if (op.t === "-") rows.push(["−", String(++la), op.v]);
      else rows.push(["+", String(++lb), op.v]);
    }
    const del = rows.filter((r) => r[0] === "−").length;
    const add = rows.length - del;
    const pct = a.length + b.length ? Math.round((200 * same) / (a.length + b.length)) : 100;
    return {
      primary: {
        label: "Differences",
        value: rows.length ? `${del} removed, ${add} added` : "Identical",
      },
      rows: [
        ["Similarity", `${pct}%`],
        ["Unchanged lines", String(same)],
        ["Lines in original", String(a.length)],
        ["Lines in changed", String(b.length)],
      ],
      ...(rows.length
        ? {
            table: {
              caption: rows.length > SHOWN ? `First ${SHOWN} of ${rows.length} changed lines` : "Changed lines",
              head: ["", "Line", "Text"],
              rows: rows.slice(0, SHOWN),
            },
          }
        : {}),
    };
  },
  examples: [
    {
      name: "a config change",
      input: null,
      expect: (r) =>
        r.primary.value === "2 removed, 3 added" &&
        r.rows![0]![1] === "44%" &&
        JSON.stringify(r.table!.rows) ===
          JSON.stringify([
            ["−", "2", "  port: 8080"],
            ["+", "2", "  port: 9090"],
            ["−", "4", "log: info"],
            ["+", "4", "log: debug"],
            ["+", "5", "cache: true"],
          ]),
    },
    {
      name: "edge: identical when spaces and capitals are ignored",
      input: null,
      opts: { a: "Hello  World", b: "hello world", ignoreSpace: true, ignoreCase: true },
      expect: (r) => r.primary.value === "Identical" && r.table === undefined && r.rows![0]![1] === "100%",
    },
    {
      name: "edge: both empty",
      input: null,
      opts: { a: "", b: "" },
      expect: (r) => r.primary.value === "Identical",
    },
  ],
};
export default def;
