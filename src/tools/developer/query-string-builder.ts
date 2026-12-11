import type { ToolDef } from "../../core/types";
import { parseUrl } from "../_lib/url";

type Opt = { base: string; spaces: "%20" | "+" };

/** key=value, key: value or key<tab>value per line; or a JSON object (arrays repeat the key). */
function pairs(text: string): [string, string][] {
  const t = text.trim();
  if (t.startsWith("{")) {
    try {
      const o = JSON.parse(t) as Record<string, unknown>;
      return Object.entries(o).flatMap(([k, v]) =>
        (Array.isArray(v) ? v : [v]).map((x): [string, string] => [
          k,
          x === null ? "" : typeof x === "object" ? JSON.stringify(x) : String(x),
        ]),
      );
    } catch {
      /* not JSON: read it as lines */
    }
  }
  return t
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => {
      const m = /^\s*([^=:\t]+?)\s*(?:=|:|\t)\s*(.*?)\s*$/.exec(l);
      return m ? [m[1]!, m[2]!] : [l.trim(), ""];
    });
}

const def: ToolDef<string, string, Opt> = {
  id: "query-string-builder",
  name: "Query String Builder",
  category: "Developer",
  template: "text",
  keywords: ["build query string", "url parameters", "encode params", "urlencode", "search params builder"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turns key = value lines (or a JSON object) into a correctly encoded query string, added to a link if you give one.",
  options: {
    defaults: { base: "", spaces: "%20" },
    fields: [
      { key: "base", label: "Link (optional)", type: "text", placeholder: "https://example.com/search" },
      {
        key: "spaces",
        label: "Spaces as",
        type: "segmented",
        choices: [
          ["%20", "%20"],
          ["+", "+ (forms)"],
        ],
      },
    ],
  },
  async run(text, o) {
    const ps = pairs(text);
    const enc = (s: string) => encodeURIComponent(s).replace(/%20/g, o.spaces === "+" ? "+" : "%20");
    const qs = ps.map(([k, v]) => `${enc(k)}=${enc(v)}`).join("&");
    const base = typeof o.base === "string" ? o.base.trim() : "";
    if (!base) return qs;
    const u = parseUrl(base);
    const hash = u.hash;
    u.hash = "";
    return u.href + (qs ? (u.search ? "&" : "?") + qs : "") + hash;
  },
  examples: [
    {
      name: "lines",
      input: "q = cold brew & tea\nsort: price\npage\t2",
      expect: "q=cold%20brew%20%26%20tea&sort=price&page=2",
    },
    {
      name: "edge: JSON onto a link with a query",
      input: '{"tag":["a","b"],"n":1,"x":null}',
      opts: { base: "https://x.io/s?lang=en#r", spaces: "+" },
      expect: "https://x.io/s?lang=en&tag=a&tag=b&n=1&x=#r",
    },
    { name: "edge: empty", input: "", expect: "" },
  ],
};
export default def;
