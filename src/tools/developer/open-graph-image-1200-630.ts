import type { ToolDef } from "../../core/types";
import { svgSrc } from "../_lib/svg";

const THEMES = {
  paper: { bg: "#F7F2E8", ink: "#2B2838", soft: "#5D5869", accent: "#B9A6E3" },
  ink: { bg: "#2B2838", ink: "#F7F2E8", soft: "#C9C2D6", accent: "#F2C48D" },
  sage: { bg: "#CFE3D2", ink: "#1F2B22", soft: "#46574A", accent: "#2B2838" },
  sky: { bg: "#C9DCF2", ink: "#1B2433", soft: "#44516A", accent: "#2B2838" },
  peach: { bg: "#F8D9C2", ink: "#2E2019", soft: "#6A4F42", accent: "#2B2838" },
} as const;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Greedy word wrap by an estimated character budget; the last line ends in … when cut. */
export function wrap(text: string, chars: number, maxLines: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const word = w.length > chars ? w.slice(0, chars - 1) + "…" : w;
    if (cur && (cur + " " + word).length > chars) {
      lines.push(cur);
      cur = word;
    } else cur = cur ? `${cur} ${word}` : word;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1]!.replace(/\s*\S*$/, "") + "…";
    return kept;
  }
  return lines;
}

type Opt = { site: string; theme: keyof typeof THEMES };

const def: ToolDef<string, string, Opt> = {
  id: "open-graph-image-1200-630",
  name: "Open Graph Image (1200×630)",
  category: "Developer",
  template: "text",
  image: { name: "og-image" },
  keywords: [
    "og image",
    "open graph image",
    "social preview image",
    "link preview image",
    "twitter card image",
    "1200x630",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Makes the 1200 × 630 picture that shows when your page is shared on WhatsApp, X, LinkedIn or Slack. The first line is the title, the next lines the description. Save as PNG and point og:image at it.",
  options: {
    defaults: { site: "example.com", theme: "paper" },
    fields: [
      { key: "site", label: "Site name", type: "text" },
      {
        key: "theme",
        label: "Colours",
        type: "segmented",
        choices: Object.keys(THEMES).map((k) => [k, k[0]!.toUpperCase() + k.slice(1)] as [string, string]),
      },
    ],
  },
  run(input, o) {
    const [title = "", ...rest] = input.trim().split(/\r?\n/);
    if (!title.trim()) return Promise.resolve("");
    const t = THEMES[o.theme] ?? THEMES.paper;
    const big = title.length <= 40;
    const fs = big ? 80 : 64;
    const lines = wrap(title, big ? 22 : 30, 3);
    const desc = wrap(rest.join(" "), 52, 2);
    const titleTop = 150;
    const descTop = titleTop + lines.length * fs * 1.1 + 36;
    const site = (o.site ?? "").trim().slice(0, 60);
    const sans = `font-family="Nunito, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"`;
    return Promise.resolve(
      [
        `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">`,
        `<rect width="1200" height="630" fill="${t.bg}"/>`,
        `<rect x="80" y="84" width="96" height="10" rx="5" fill="${t.accent}"/>`,
        ...lines.map(
          (l, i) =>
            `<text x="80" y="${Math.round(titleTop + fs + i * fs * 1.1)}" ${sans} font-size="${fs}" font-weight="800" fill="${t.ink}">${esc(l)}</text>`,
        ),
        ...desc.map(
          (l, i) =>
            `<text x="80" y="${Math.round(descTop + 32 + i * 46)}" ${sans} font-size="32" fill="${t.soft}">${esc(l)}</text>`,
        ),
        site
          ? `<circle cx="90" cy="551" r="10" fill="${t.accent}"/><text x="114" y="562" ${sans} font-size="30" font-weight="700" fill="${t.ink}">${esc(site)}</text>`
          : "",
        "</svg>",
      ].join("\n"),
    );
  },
  preview: (out) => (out ? [{ style: { aspectRatio: "1200 / 630" }, src: svgSrc(out) }] : []),
  examples: [
    {
      name: "title, description and site name",
      input: "Ship faster with fewer meetings\nA field guide for small teams.",
      expect: (o: unknown) =>
        String(o).includes(">Ship faster with fewer</text>") &&
        String(o).includes(">A field guide for small teams.</text>") &&
        String(o).includes(">example.com</text>"),
    },
    {
      name: "edge: a long title is cut to 3 lines with …, & is escaped",
      input: "Tom & Jerry ".repeat(20),
      opts: { theme: "ink", site: "" },
      expect: (o: unknown) =>
        (String(o).match(/font-size="64"/g) ?? []).length === 3 &&
        String(o).includes("…") &&
        String(o).includes("&amp;") &&
        !String(o).includes("<circle"),
    },
    { name: "edge: empty input draws nothing", input: "  \n ", expect: "" },
  ],
};
export default def;
