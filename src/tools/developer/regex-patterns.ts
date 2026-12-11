import type { ToolDef } from "../../core/types";

/** [name, pattern, flags]. Practical patterns, written for JavaScript; none of them backtracks badly. */
export const PATTERNS: [string, string, string][] = [
  ["Email address", "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}", "g"],
  ["Web address (http, https)", "https?:\\/\\/[^\\s/$.?#][^\\s]*", "gi"],
  ["Domain name", "\\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,}\\b", "gi"],
  [
    "IPv4 address",
    "\\b(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)(?:\\.(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)){3}\\b",
    "g",
  ],
  ["IPv6 address (full form)", "\\b(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}\\b", "g"],
  ["MAC address", "\\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\\b", "g"],
  ["Hex colour", "#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\\b", "g"],
  ["Date, ISO (2026-12-31)", "\\b\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])\\b", "g"],
  ["Date, day first (31/12/2026)", "\\b(?:0?[1-9]|[12]\\d|3[01])[/.-](?:0?[1-9]|1[0-2])[/.-]\\d{4}\\b", "g"],
  ["Time, 24-hour", "\\b(?:[01]\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?\\b", "g"],
  ["Whole number", "[-+]?\\b\\d+\\b", "g"],
  ["Decimal number", "[-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][-+]?\\d+)?", "g"],
  ["Phone number, international (+44…)", "\\+[1-9]\\d{6,14}\\b", "g"],
  ["Mobile number, India", "(?:\\+91[\\s-]?)?\\b[6-9]\\d{9}\\b", "g"],
  ["ZIP code, US", "\\b\\d{5}(?:-\\d{4})?\\b", "g"],
  ["PIN code, India", "\\b[1-9]\\d{5}\\b", "g"],
  ["Postcode, UK", "\\b[A-Z]{1,2}\\d[A-Z\\d]? ?\\d[A-Z]{2}\\b", "gi"],
  ["PAN, India", "\\b[A-Z]{5}\\d{4}[A-Z]\\b", "g"],
  ["GSTIN, India", "\\b\\d{2}[A-Z]{5}\\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\\b", "g"],
  ["Card number shape (13–19 digits)", "\\b(?:\\d[ -]?){12,18}\\d\\b", "g"],
  ["UUID", "\\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}\\b", "g"],
  [
    "Version number (semver)",
    "\\bv?(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)(?:-[\\w.-]+)?(?:\\+[\\w.-]+)?\\b",
    "g",
  ],
  ["Hashtag", "#[\\p{L}\\p{N}_]+", "gu"],
  ["Mention (@name)", "\\B@\\w{1,30}", "g"],
  ["Emoji", "\\p{Extended_Pictographic}", "gu"],
  ["HTML tag", "<\\/?[A-Za-z][^>]*>", "g"],
  ["URL slug (a-line)", "^[a-z0-9]+(?:-[a-z0-9]+)*$", "gm"],
  ["Username, 3–16 letters, digits, _", "^\\w{3,16}$", "gm"],
  ["Strong password (12+, mixed, symbol)", "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^\\w\\s]).{12,}$", "gm"],
  ["Repeated word (the the)", "\\b(\\w+)\\s+\\1\\b", "gi"],
  ["Trailing spaces", "[ \\t]+$", "gm"],
  ["Blank line", "^[ \\t]*$", "gm"],
];

const lit = ([, p, f]: (typeof PATTERNS)[number]) => `/${p}/${f}`;

const def: ToolDef<string, string> = {
  id: "regex-patterns",
  name: "Regex Patterns",
  category: "Developer",
  template: "text",
  keywords: ["regex", "patterns", "cheat sheet", "email regex", "url regex", "phone regex", "library", "common"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Common ready-made patterns. Paste text to see which of them match in it.",
  async run(text) {
    if (!text.trim()) return PATTERNS.map((p) => `${p[0]}\n${lit(p)}`).join("\n\n");
    const hits = PATTERNS.flatMap((p) => {
      const found = [...text.matchAll(new RegExp(p[1], p[2]))].map((m) => m[0]).filter(Boolean);
      if (!found.length) return [];
      const shown = found.slice(0, 3).map((s) => JSON.stringify(s.length > 40 ? s.slice(0, 40) + "…" : s));
      const n = found.length;
      return [`${p[0]}: ${n} ${n === 1 ? "match" : "matches"}, ${shown.join(", ")}${n > 3 ? ", …" : ""}\n${lit(p)}`];
    });
    return hits.length ? hits.join("\n\n") : `None of the ${PATTERNS.length} patterns match this text.`;
  },
  examples: [
    {
      name: "an email and a date",
      input: "Mail ana@x.io by 2026-12-31",
      expect: (o) =>
        o.startsWith('Email address: 1 match, "ana@x.io"') &&
        o.includes("Date, ISO (2026-12-31): 1 match") &&
        !o.includes("UUID"),
    },
    { name: "edge: empty lists every pattern", input: "", expect: (o) => o.split("\n\n").length === PATTERNS.length },
    { name: "edge: nothing matches", input: "?!", expect: `None of the ${PATTERNS.length} patterns match this text.` },
  ],
};
export default def;
