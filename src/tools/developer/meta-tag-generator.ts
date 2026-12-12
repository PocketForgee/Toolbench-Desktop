import { ToolError, type ToolDef } from "../../core/types";
import { htmlEncode } from "../_lib/codec";
import { parseUrl } from "../_lib/url";

type Opt = {
  title: string;
  description: string;
  url: string;
  image: string;
  siteName: string;
  twitter: string;
  type: "website" | "article" | "product";
  index: boolean;
};

const def: ToolDef<null, string, Opt> = {
  id: "meta-tag-generator",
  name: "Meta Tag Generator",
  category: "Developer",
  template: "generator",
  keywords: ["meta tags", "open graph", "og tags", "twitter card", "seo head", "social preview", "html head"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "The <head> tags for search and link previews: title, description, canonical link, Open Graph and X card. Warns when the title or description will be cut off.",
  options: {
    defaults: {
      title: "Ultimate Tool Kit: 1000 tools that work offline",
      description: "Compress images, merge PDFs, format JSON and more, right on your device. No uploads, no account.",
      url: "https://example.com/",
      image: "/og.png",
      siteName: "Ultimate Tool Kit",
      twitter: "",
      type: "website",
      index: true,
    },
    fields: [
      { key: "title", label: "Title", type: "text", hint: "About 60 characters show in search results" },
      { key: "description", label: "Description", type: "text", multiline: true, hint: "About 155 characters show" },
      { key: "url", label: "Page URL", type: "text", placeholder: "https://example.com/page" },
      { key: "image", label: "Preview image", type: "text", placeholder: "/og.png, 1200×630" },
      { key: "siteName", label: "Site name", type: "text" },
      { key: "twitter", label: "X / Twitter handle (optional)", type: "text", placeholder: "@yoursite" },
      {
        key: "type",
        label: "Page type",
        type: "segmented",
        choices: [
          ["website", "Website"],
          ["article", "Article"],
          ["product", "Product"],
        ],
      },
      { key: "index", label: "Let search engines list this page", type: "toggle" },
    ],
  },
  async run(_, o) {
    const str = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
    const title = str(o.title);
    if (!title) throw new ToolError("Enter the page title.");
    const desc = str(o.description);
    const url = str(o.url) ? parseUrl(str(o.url)).href : "";
    let image = str(o.image);
    if (image && !/^https?:\/\//i.test(image)) {
      if (!url)
        throw new ToolError("Link previews need the image's full address. Add the page URL or an https:// image.");
      try {
        image = new URL(image, url).href;
      } catch {
        throw new ToolError("The preview image address isn't a valid link.");
      }
    }
    const e = (s: string) => htmlEncode(s);
    const meta = (attr: string, k: string, v: string) => (v ? [`<meta ${attr}="${k}" content="${e(v)}">`] : []);
    const warn: string[] = [];
    if (title.length > 60)
      warn.push(`<!-- The title is ${title.length} characters; search results cut it near 60. -->`);
    if (desc.length > 160)
      warn.push(`<!-- The description is ${desc.length} characters; search results cut it near 155. -->`);
    const type = ["website", "article", "product"].includes(o.type) ? o.type : "website";
    const handle = str(o.twitter).replace(/^@?/, "@").replace(/^@$/, "");
    return [
      ...warn,
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      `<title>${e(title)}</title>`,
      ...meta("name", "description", desc),
      ...(url ? [`<link rel="canonical" href="${e(url)}">`] : []),
      ...(o.index === false ? ['<meta name="robots" content="noindex, nofollow">'] : []),
      "",
      ...meta("property", "og:type", type),
      ...meta("property", "og:title", title),
      ...meta("property", "og:description", desc),
      ...meta("property", "og:url", url),
      ...meta("property", "og:image", image),
      ...meta("property", "og:site_name", str(o.siteName)),
      "",
      ...meta("name", "twitter:card", image ? "summary_large_image" : "summary"),
      ...meta("name", "twitter:site", handle),
    ].join("\n");
  },
  examples: [
    {
      name: "a home page",
      input: null,
      expect: (s) =>
        s.includes("<title>Ultimate Tool Kit: 1000 tools that work offline</title>") &&
        s.includes('<meta property="og:image" content="https://example.com/og.png">') &&
        s.includes('<meta name="twitter:card" content="summary_large_image">') &&
        !s.includes("robots") &&
        !s.includes("<!--"),
    },
    {
      name: "edge: escapes quotes, warns on length, noindex",
      input: null,
      opts: {
        title: 'The "best" <tools> & tips for writing very long titles that search cuts',
        image: "",
        twitter: "kit",
        index: false,
      },
      expect: (s) =>
        s.startsWith("<!-- The title is 71 characters") &&
        s.includes("<title>The &quot;best&quot; &lt;tools&gt; &amp; tips") &&
        s.includes('content="noindex, nofollow"') &&
        s.includes('content="summary">') &&
        s.includes('content="@kit"'),
    },
    {
      name: "invalid: relative image with no page URL",
      input: null,
      opts: { url: "" },
      error: "full address",
    },
    { name: "invalid: no title", input: null, opts: { title: "" }, error: "page title" },
  ],
};
export default def;
