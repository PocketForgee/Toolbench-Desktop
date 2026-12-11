import type { ToolDef } from "../../core/types";
import { dropParams, eachUrl, isTracking, unwrap } from "../_lib/url";

type Opt = { unwrap: boolean; allParams: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "url-cleaner",
  name: "URL Cleaner",
  category: "Security",
  template: "text",
  keywords: [
    "clean url",
    "remove tracking",
    "fbclid",
    "gclid",
    "tracking parameters",
    "privacy link",
    "unwrap redirect",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Strips tracking from links before you share them: utm tags, click IDs (fbclid, gclid, msclkid…), share IDs, and Google, Facebook or Outlook redirect wrappers. Parameters the page needs stay.",
  options: {
    defaults: { unwrap: true, allParams: false },
    fields: [
      { key: "unwrap", label: "Open redirect wrappers (google.com/url?q=…)", type: "toggle" },
      {
        key: "allParams",
        label: "Remove every parameter",
        type: "toggle",
        hint: "Shortest link; some pages need their parameters",
      },
    ],
  },
  async run(text, o) {
    return eachUrl(text, (u0) => {
      const u = o.unwrap !== false ? unwrap(u0) : u0;
      const { url, removed } = dropParams(u, (k) => o.allParams === true || isTracking(k, u.hostname));
      return removed.length || u !== u0 ? url.href : null;
    });
  },
  examples: [
    {
      name: "a shared link",
      input: "https://www.example.com/item/42?color=red&fbclid=IwAR0x&utm_source=fb&gclid=abc",
      expect: "https://www.example.com/item/42?color=red",
    },
    {
      name: "edge: Google redirect and a YouTube share",
      input:
        "https://www.google.com/url?q=https://youtu.be/dQw4w9WgXcQ%3Fsi%3DxYz&sa=D and https://x.com/a/status/1?s=20&t=k",
      expect: "https://youtu.be/dQw4w9WgXcQ and https://x.com/a/status/1",
    },
    {
      name: "edge: every parameter",
      input: "https://a.io/p?id=1&x=2#h",
      opts: { allParams: true },
      expect: "https://a.io/p#h",
    },
  ],
};
export default def;
