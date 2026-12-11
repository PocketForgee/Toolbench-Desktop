import type { ToolDef } from "../../core/types";
import { compile, matches, RX_DEFAULTS, RX_FIELDS, type RxOpts } from "../_lib/rx";

const SHOW = 500;
const q = (s: string) => JSON.stringify(s);

const def: ToolDef<string, string, RxOpts> = {
  id: "regex-tester",
  name: "Regex Tester",
  category: "Developer",
  template: "text",
  keywords: ["regex", "regular expression", "test", "match", "groups", "pattern", "regexp"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  worker: true,
  about: "Tries a regular expression on your text: every match, where it is, and its groups.",
  options: { defaults: RX_DEFAULTS, fields: RX_FIELDS },
  async run(text, o) {
    const re = compile(o);
    if (!re) return "";
    const all = matches(text, re);
    if (!all.length) return "No matches.";
    const lines = all.slice(0, SHOW).map((m, k) => {
      const groups = m.slice(1).map((g, j) => `$${j + 1} ${g === undefined ? "–" : q(g)}`);
      const named = Object.entries(m.groups ?? {}).map(([n, g]) => `${n} ${g === undefined ? "–" : q(g)}`);
      const extra = [...groups, ...named];
      return `${k + 1}. ${q(m[0])} at ${m.index}–${m.index + m[0].length}${extra.length ? `\n   ${extra.join(", ")}` : ""}`;
    });
    const head = `${all.length >= 10_000 ? "10,000+" : all.length.toLocaleString("en-US")} ${all.length === 1 ? "match" : "matches"}`;
    if (all.length > SHOW) lines.push(`… the first ${SHOW} are shown.`);
    return [head, ...lines].join("\n");
  },
  examples: [
    {
      name: "dates with named groups",
      input: "Due 2026-12-12, paid 2027-01-05",
      opts: { pattern: "(?<y>\\d{4})-(\\d\\d)-\\d\\d" },
      expect:
        '2 matches\n1. "2026-12-12" at 4–14\n   $1 "2026", $2 "12", y "2026"\n2. "2027-01-05" at 21–31\n   $1 "2027", $2 "01", y "2027"',
    },
    {
      name: "edge: /literal/flags pasted",
      input: "Cat cat",
      opts: { pattern: "/cat/i" },
      expect: '2 matches\n1. "Cat" at 0–3\n2. "cat" at 4–7',
    },
    { name: "edge: no match", input: "abc", opts: { pattern: "\\d" }, expect: "No matches." },
    { name: "invalid: bad pattern", input: "abc", opts: { pattern: "(a" }, error: "Not a valid pattern" },
  ],
};
export default def;
