import { ToolError, type ToolDef } from "../../core/types";
import { col, esc, FONT, inkOn, wrap, own } from "../_lib/graphic";

type Opt = {
  size: string;
  title: string;
  sub: string;
  site: string;
  bg: string;
  accent: string;
  layout: "left" | "center";
};

const SIZES: Record<string, [string, number, number]> = {
  og: ["Link preview 1200 × 630", 1200, 630],
  x: ["X post 1600 × 900", 1600, 900],
  square: ["Instagram post 1080 × 1080", 1080, 1080],
  portrait: ["Instagram portrait 1080 × 1350", 1080, 1350],
  story: ["Story 1080 × 1920", 1080, 1920],
  linkedin: ["LinkedIn post 1200 × 627", 1200, 627],
  yt: ["YouTube thumbnail 1280 × 720", 1280, 720],
};

export function socialCard(o: Opt): string {
  const s = own(SIZES, o.size);
  if (!s) throw new ToolError("Pick a size.");
  const [, w, h] = s;
  const title = String(o.title ?? "").trim();
  if (!title) throw new ToolError("Write a title.");
  const bg = col(o.bg, "Background");
  const ink = inkOn(bg);
  const accent = col(o.accent, "Accent");
  const pad = Math.round(w * 0.08);
  const big = Math.round(Math.min(w, h * 1.6) * 0.075);
  const lines = wrap(title, Math.max(8, Math.floor((w - 2 * pad) / (big * 0.55))), 4);
  const center = o.layout === "center";
  const x = center ? w / 2 : pad;
  const anchor = center ? "middle" : "start";
  const blockH = lines.length * big * 1.12;
  let y = (h - blockH) / 2 + big * 0.85;
  const t = lines
    .map((l) => {
      const out = `<text x="${x}" y="${y.toFixed(0)}" font-size="${big}" font-weight="800" fill="${ink}" text-anchor="${anchor}">${esc(l)}</text>`;
      y += big * 1.12;
      return out;
    })
    .join("");
  const sub = String(o.sub ?? "").trim()
    ? wrap(o.sub, Math.floor((w - 2 * pad) / (big * 0.26)), 2)
        .map(
          (l, i) =>
            `<text x="${x}" y="${(y + big * 0.2 + i * big * 0.6).toFixed(0)}" font-size="${Math.round(big * 0.45)}" fill="${ink}" fill-opacity="0.75" text-anchor="${anchor}">${esc(l)}</text>`,
        )
        .join("")
    : "";
  const site = String(o.site ?? "").trim()
    ? `<text x="${x}" y="${h - pad * 0.7}" font-size="${Math.round(big * 0.4)}" font-weight="700" fill="${accent}" text-anchor="${anchor}">${esc(o.site.trim())}</text>`
    : "";
  const bar = `<rect x="${center ? w / 2 - pad / 2 : pad}" y="${pad * 0.7}" width="${pad}" height="${Math.max(6, Math.round(big * 0.12))}" rx="4" fill="${accent}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${esc(FONT)}"><rect width="100%" height="100%" fill="${bg}"/>${bar}${t}${sub}${site}</svg>`;
}

const def: ToolDef<null, string, Opt> = {
  id: "social-image-maker",
  name: "Social Image Maker",
  category: "Social",
  template: "generator",
  image: { name: "social-image", scale: 1 },
  keywords: ["og image maker", "link preview image", "social media card", "quote post image"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Make a clean text card for a link preview (Open Graph), a post, a story or a YouTube thumbnail: a big title, an optional line under it and your site or handle, at the exact size each network wants.",
  options: {
    defaults: {
      size: "og",
      title: "Ten tools that work offline",
      sub: "No sign-up, nothing uploaded",
      site: "toolkit.app",
      bg: "#f7f2e8",
      accent: "#e07a5f",
      layout: "left",
    },
    fields: [
      { key: "size", label: "For", type: "select", choices: Object.entries(SIZES).map(([k, v]) => [k, v[0]]) },
      { key: "title", label: "Title", type: "text", multiline: true },
      { key: "sub", label: "Line under it", type: "text" },
      { key: "site", label: "Site or handle", type: "text" },
      {
        key: "layout",
        label: "Align",
        type: "segmented",
        choices: [
          ["left", "Left"],
          ["center", "Centre"],
        ],
      },
      { key: "bg", label: "Background", type: "color" },
      { key: "accent", label: "Accent", type: "color" },
    ],
  },
  async run(_, o) {
    return socialCard(o);
  },
  examples: [
    {
      name: "a link preview card",
      input: null,
      expect: (s) =>
        s.includes('width="1200" height="630"') && s.includes(">toolkit.app</text>") && s.includes('fill="#111111"'),
    },
    {
      name: "edge: a long title wraps to at most four lines",
      input: null,
      opts: { title: "word ".repeat(80) },
      expect: (s) => (s.match(/font-weight="800"/g) ?? []).length === 4 && s.includes("…"),
    },
    { name: "invalid: no title", input: null, opts: { title: " " }, error: "Write a title" },
  ],
};
export default def;
