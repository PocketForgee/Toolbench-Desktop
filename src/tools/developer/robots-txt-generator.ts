import { ToolError, type ToolDef } from "../../core/types";
import { parseUrl } from "../_lib/url";

type Opt = {
  mode: "allow" | "block" | "custom";
  disallow: string;
  allow: string;
  blockAi: boolean;
  delay: number;
  sitemap: string;
};

// Crawlers that collect AI training data. Search crawlers (Googlebot, Bingbot) are separate and stay allowed.
const AI_BOTS = [
  "GPTBot",
  "ClaudeBot",
  "CCBot",
  "Google-Extended",
  "Applebot-Extended",
  "PerplexityBot",
  "Bytespider",
  "meta-externalagent",
];

function paths(text: unknown): string[] {
  return (typeof text === "string" ? text : "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((p) => {
      if (/\s/.test(p)) throw new ToolError(`“${p}” has a space. Use %20 or remove it.`);
      return /^[/*]/.test(p) ? p : `/${p}`;
    });
}

const def: ToolDef<null, string, Opt> = {
  id: "robots-txt-generator",
  name: "robots.txt Generator",
  category: "Developer",
  template: "generator",
  keywords: ["robots.txt", "disallow", "crawler rules", "block ai bots", "gptbot", "sitemap", "seo crawl"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Writes a robots.txt: allow or block crawlers, keep private paths out, block AI training bots and point to your sitemap. Rules ask; they don't lock anything.",
  options: {
    defaults: {
      mode: "custom",
      disallow: "/admin/\n/cart",
      allow: "",
      blockAi: false,
      delay: 0,
      sitemap: "https://example.com/sitemap.xml",
    },
    fields: [
      {
        key: "mode",
        label: "All crawlers",
        type: "segmented",
        choices: [
          ["allow", "Allow all"],
          ["custom", "Allow, except paths"],
          ["block", "Block all"],
        ],
      },
      {
        key: "disallow",
        label: "Keep out",
        type: "text",
        multiline: true,
        placeholder: "/admin/",
        hint: "One path per line. * matches anything, $ ends a match",
        when: (o) => o.mode === "custom",
      },
      {
        key: "allow",
        label: "Allow inside those (optional)",
        type: "text",
        multiline: true,
        placeholder: "/admin/help/",
        when: (o) => o.mode === "custom",
      },
      {
        key: "blockAi",
        label: "Block AI training crawlers",
        type: "toggle",
        hint: "GPTBot, ClaudeBot, CCBot and others",
      },
      { key: "delay", label: "Crawl delay", type: "number", min: 0, max: 60, unit: "s" },
      { key: "sitemap", label: "Sitemap URL (optional)", type: "text" },
    ],
  },
  async run(_, o) {
    const rules =
      o.mode === "block"
        ? ["Disallow: /"]
        : o.mode === "custom"
          ? [...paths(o.disallow).map((p) => `Disallow: ${p}`), ...paths(o.allow).map((p) => `Allow: ${p}`)]
          : [];
    const delay = Number.isFinite(o.delay) ? Math.min(60, Math.max(0, Math.round(o.delay))) : 0;
    const groups = [
      ["User-agent: *", ...(rules.length ? rules : ["Allow: /"]), ...(delay ? [`Crawl-delay: ${delay}`] : [])].join(
        "\n",
      ),
    ];
    if (o.blockAi === true && o.mode !== "block")
      groups.push(["# AI training crawlers", ...AI_BOTS.map((b) => `User-agent: ${b}`), "Disallow: /"].join("\n"));
    const site = typeof o.sitemap === "string" ? o.sitemap.trim() : "";
    if (site) {
      const u = parseUrl(site);
      if (!/^https?:$/.test(u.protocol) || !u.hostname.includes("."))
        throw new ToolError("The sitemap needs its full address, like https://example.com/sitemap.xml.");
      groups.push(`Sitemap: ${u.href}`);
    }
    return groups.join("\n\n");
  },
  examples: [
    {
      name: "a shop that hides admin and cart",
      input: null,
      expect: "User-agent: *\nDisallow: /admin/\nDisallow: /cart\n\nSitemap: https://example.com/sitemap.xml",
    },
    {
      name: "edge: allow all, block AI, delay, no sitemap",
      input: null,
      opts: { mode: "allow", blockAi: true, delay: 5, sitemap: "" },
      expect: (s) =>
        s.startsWith("User-agent: *\nAllow: /\nCrawl-delay: 5\n\n# AI training crawlers\nUser-agent: GPTBot\n") &&
        s.endsWith("User-agent: meta-externalagent\nDisallow: /"),
    },
    {
      name: "edge: paths get a leading slash",
      input: null,
      opts: { disallow: "tmp\n*.pdf$", allow: "tmp/ok", sitemap: "" },
      expect: "User-agent: *\nDisallow: /tmp\nDisallow: *.pdf$\nAllow: /tmp/ok",
    },
    { name: "invalid: a path with a space", input: null, opts: { disallow: "/my files" }, error: "has a space" },
  ],
};
export default def;
