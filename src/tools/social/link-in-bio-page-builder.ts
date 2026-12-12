import { ToolError, type PreviewBox, type ToolDef } from "../../core/types";
import { col, esc, inkOn } from "../_lib/graphic";
import { initials } from "./profile-picture-maker";

type Opt = { name: string; bio: string; links: string; bg: string; accent: string; style: "filled" | "outline" };

/** "Title | https://…" a line; bare links get their host as the title. */
export function parseLinks(text: string): { title: string; url: string }[] {
  return String(text ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const bar = l.lastIndexOf("|");
      const [title, raw] = bar >= 0 ? [l.slice(0, bar).trim(), l.slice(bar + 1).trim()] : ["", l];
      const url = /^(https?:|mailto:|tel:)/i.test(raw)
        ? raw
        : /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(raw)
          ? `https://${raw}`
          : "";
      if (!url) throw new ToolError(`"${l.slice(0, 40)}" needs a link: Title | https://…`);
      let host: string;
      try {
        host = new URL(url).host.replace(/^www\./, "") || raw;
      } catch {
        throw new ToolError(`"${raw.slice(0, 40)}" isn't a link.`);
      }
      return { title: title || host, url };
    });
}

export function bioPage(o: Opt): string {
  const name = String(o.name ?? "").trim();
  if (!name) throw new ToolError("Type your name.");
  const links = parseLinks(o.links);
  if (!links.length) throw new ToolError("Add at least one link.");
  const bg = col(o.bg, "Background");
  const ink = inkOn(bg);
  const accent = col(o.accent, "Button colour");
  const btnInk = inkOn(accent);
  const btn =
    o.style === "outline"
      ? `border:2px solid ${ink};color:${ink};background:transparent`
      : `background:${accent};color:${btnInk};border:2px solid ${accent}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)}</title>
<meta name="description" content="${esc(String(o.bio ?? "").trim() || name)}">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:${bg};color:${ink};font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;display:flex;justify-content:center}
main{width:100%;max-width:520px;padding:56px 20px;text-align:center}
.av{width:96px;height:96px;border-radius:50%;margin:0 auto 16px;display:grid;place-items:center;background:${accent};color:${btnInk};font-size:36px;font-weight:700}
h1{font-size:24px;margin:0 0 8px}p{margin:0 0 28px;opacity:.8;line-height:1.5}
a{display:block;padding:16px;margin:0 0 12px;border-radius:14px;text-decoration:none;font-weight:600;${btn};transition:transform .12s}
a:hover,a:focus-visible{transform:translateY(-2px)}a:focus-visible{outline:3px solid ${ink};outline-offset:3px}
</style>
</head>
<body>
<main>
<div class="av" aria-hidden="true">${esc(initials(name))}</div>
<h1>${esc(name)}</h1>
${String(o.bio ?? "").trim() ? `<p>${esc(o.bio.trim())}</p>` : ""}
${links.map((l) => `<a href="${esc(l.url)}" rel="noopener">${esc(l.title)}</a>`).join("\n")}
</main>
</body>
</html>
`;
}

const def: ToolDef<null, string, Opt> = {
  id: "link-in-bio-page-builder",
  name: "Link-in-Bio Page Builder",
  category: "Social",
  template: "generator",
  save: { name: "index.html", mime: "text/html" },
  keywords: ["link in bio", "linktree alternative", "bio links page", "one page for all my links"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Build your own link-in-bio page (a Linktree alternative) as one small HTML file with no tracking: your name, a line about you and a button per link. Host it free on GitHub Pages, Netlify or any web host, then put its address in your profiles.",
  options: {
    defaults: {
      name: "Asha Verma",
      bio: "Illustrator in Pune. Prints, workshops and commissions.",
      links:
        "Portfolio | https://example.com\nInstagram | https://instagram.com/example\nShop | example.com/shop\nEmail me | mailto:hello@example.com",
      bg: "#f7f2e8",
      accent: "#2b2838",
      style: "filled",
    },
    fields: [
      { key: "name", label: "Name", type: "text" },
      { key: "bio", label: "About you", type: "text" },
      { key: "links", label: "Links: Title | address, one a line", type: "text", multiline: true },
      {
        key: "style",
        label: "Buttons",
        type: "segmented",
        choices: [
          ["filled", "Filled"],
          ["outline", "Outline"],
        ],
      },
      { key: "bg", label: "Background", type: "color" },
      { key: "accent", label: "Button colour", type: "color" },
    ],
  },
  async run(_, o) {
    return bioPage(o);
  },
  preview(out): PreviewBox[] {
    return [{ style: { height: "420px" }, doc: out }];
  },
  examples: [
    {
      name: "four links with titles",
      input: null,
      expect: (s) =>
        s.includes('<a href="https://example.com/shop" rel="noopener">Shop</a>') &&
        s.includes(">AV</div>") &&
        (s.match(/<a href/g) ?? []).length === 4,
    },
    {
      name: "edge: a bare link takes its host as the title, and text is escaped",
      input: null,
      opts: { links: "www.example.org", name: "Tom & Jerry" },
      expect: (s) => s.includes(">example.org</a>") && s.includes("<h1>Tom &amp; Jerry</h1>"),
    },
    { name: "invalid: a line with no link", input: null, opts: { links: "My shop" }, error: "needs a link" },
  ],
};
export default def;
