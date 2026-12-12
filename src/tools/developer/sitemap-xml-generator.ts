import { ToolError, type ToolDef } from "../../core/types";
import { parseUrl } from "../_lib/url";

type Opt = { urls: string; lastmod: string; changefreq: string };

const FREQ = ["", "always", "hourly", "daily", "weekly", "monthly", "yearly", "never"];
const xml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);

const def: ToolDef<null, string, Opt> = {
  id: "sitemap-xml-generator",
  name: "sitemap.xml Generator",
  category: "Developer",
  template: "generator",
  keywords: ["sitemap", "sitemap.xml", "xml sitemap", "search console", "seo", "list of urls"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turns a list of page links into a sitemap.xml for Google Search Console and Bing. Paths like /about use the first full link's site; repeats are removed.",
  options: {
    defaults: {
      urls: "https://example.com/\n/pricing\n/blog/first-post\n/about?ref=nav&lang=en",
      lastmod: "",
      changefreq: "",
    },
    fields: [
      {
        key: "urls",
        label: "Pages",
        type: "text",
        multiline: true,
        hint: "One per line. Start with a full https:// link",
      },
      { key: "lastmod", label: "Last changed (optional)", type: "text", placeholder: "2026-12-01" },
      {
        key: "changefreq",
        label: "Changes",
        type: "select",
        choices: [
          ["", "Don't say (Google ignores it)"],
          ["daily", "Daily"],
          ["weekly", "Weekly"],
          ["monthly", "Monthly"],
          ["yearly", "Yearly"],
          ["always", "Always"],
          ["hourly", "Hourly"],
          ["never", "Never"],
        ],
      },
    ],
  },
  async run(_, o) {
    const lines = (typeof o.urls === "string" ? o.urls : "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) throw new ToolError("Add the page links, one per line.");
    let base: URL | undefined;
    const locs = new Set<string>();
    for (const l of lines) {
      if (l.startsWith("/") && !l.startsWith("//")) {
        if (!base) throw new ToolError(`“${l}” is a path. Put a full link (https://…) above it first.`);
        locs.add(new URL(l, base).href);
        continue;
      }
      const u = parseUrl(l);
      if (!/^https?:$/.test(u.protocol)) throw new ToolError(`“${l}” isn't a web page link.`);
      if (base && u.host !== base.host)
        throw new ToolError(`A sitemap covers one site: found ${base.host} and ${u.host}.`);
      base ??= u;
      locs.add(u.href);
    }
    if (locs.size > 50_000) throw new ToolError("One sitemap holds at most 50,000 links. Split the list.");
    const mod = typeof o.lastmod === "string" ? o.lastmod.trim() : "";
    const day = new Date(mod);
    if (mod && !(/^\d{4}-\d{2}-\d{2}$/.test(mod) && !isNaN(day.getTime()) && day.toISOString().startsWith(mod)))
      throw new ToolError("Write the date as YYYY-MM-DD, like 2026-12-01.");
    const freq = FREQ.includes(o.changefreq) ? o.changefreq : "";
    const extra = [
      ...(mod ? [`    <lastmod>${mod}</lastmod>`] : []),
      ...(freq ? [`    <changefreq>${freq}</changefreq>`] : []),
    ];
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...[...locs].map((l) => ["  <url>", `    <loc>${xml(l)}</loc>`, ...extra, "  </url>"].join("\n")),
      "</urlset>",
    ].join("\n");
  },
  examples: [
    {
      name: "four pages",
      input: null,
      expect: (s) =>
        s.includes("<loc>https://example.com/pricing</loc>") &&
        s.includes("<loc>https://example.com/about?ref=nav&amp;lang=en</loc>") &&
        s.split("<url>").length === 5,
    },
    {
      name: "edge: repeats, date and frequency",
      input: null,
      opts: { urls: "example.com\nhttps://example.com/", lastmod: "2026-02-28", changefreq: "weekly" },
      expect:
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>https://example.com/</loc>\n    <lastmod>2026-02-28</lastmod>\n    <changefreq>weekly</changefreq>\n  </url>\n</urlset>',
    },
    { name: "invalid: two sites", input: null, opts: { urls: "a.com/x\nb.com/y" }, error: "one site" },
    { name: "invalid: impossible date", input: null, opts: { lastmod: "2026-02-30" }, error: "YYYY-MM-DD" },
  ],
};
export default def;
