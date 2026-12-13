import { ToolError, type ToolDef } from "../../core/types";
import { colorOf, str, textMm, withFont } from "../_lib/design";
import { esc } from "../_lib/doc";
import { inkOn } from "../_lib/graphic";

type Opt = {
  name: string;
  tagline: string;
  icon: string;
  layout: string;
  color: string;
  ink: string;
  bg: string;
  font: string;
};
type Icon = [name: string, tags: string, inner: string];

let icons: Promise<Icon[]> | null = null;
const load = () => (icons ??= import("../../data/lucide.json").then((m) => m.default as Icon[]));

/** The best icon for a word: same name, then a name starting with it, then a name or tag containing it. */
export function findIcon(all: Icon[], q: string): Icon | null {
  const w = q.trim().toLowerCase().replace(/\s+/g, "-");
  if (!w) return null;
  return (
    all.find(([n]) => n === w) ??
    all.find(([n]) => n.startsWith(w)) ??
    all.find(([n]) => n.includes(w)) ??
    all.find(([, t]) => t.split(/[\s,]+/).includes(w)) ??
    null
  );
}

/** Text width in px at `px` size (Inter; serif is about the same). */
const tw = (s: string, px: number, bold: boolean) => (textMm(s, px * 0.75, bold) * 96) / 25.4;

export async function logo(o: Opt) {
  const name = str(o.name, 40);
  if (!name) throw new ToolError("Add the name for the logo.");
  const tag = str(o.tagline, 60);
  const c = colorOf(o.color, "#2b4c7e");
  const ink = colorOf(o.ink, "#1f1f21");
  let icon: Icon | null = null;
  if (str(o.icon, 40)) {
    icon = findIcon(await load(), str(o.icon, 40));
    if (!icon)
      throw new ToolError(`No icon matches “${str(o.icon, 40)}”. Try a simple word like coffee, leaf, rocket or home.`);
  }
  const family =
    o.font === "serif"
      ? "Georgia, 'Noto Serif', 'Times New Roman', serif"
      : "Inter, 'Segoe UI', Roboto, Arial, sans-serif";
  const [NS, TS, pad] = [56, 20, 32];
  const nw = tw(name, NS, true);
  const tgw = tag ? tw(tag, TS, false) : 0;
  const draw = (x: number, y: number, size: number, stroke: string) =>
    icon
      ? `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon[2]}</g>`
      : "";
  const text = (x: number, y: number, anchor: string) =>
    `<text x="${x}" y="${y}" font-size="${NS}" font-weight="700" fill="${ink}" text-anchor="${anchor}" letter-spacing="-1">${esc(name)}</text>` +
    (tag
      ? `<text x="${x}" y="${y + 34}" font-size="${TS}" fill="${c}" text-anchor="${anchor}" letter-spacing="0.5">${esc(tag)}</text>`
      : "");
  let W: number;
  let H: number;
  let body: string;
  if (o.layout === "above") {
    const is = icon ? 96 : 0;
    W = Math.ceil(Math.max(nw, tgw, is) + 2 * pad);
    H = Math.ceil(pad + (icon ? is + 20 : 0) + NS + (tag ? 34 : 0) + pad);
    body = draw((W - is) / 2, pad, is, c) + text(W / 2, pad + (icon ? is + 20 : 0) + NS * 0.8, "middle");
  } else {
    const badge = o.layout === "badge" && icon;
    const box = icon ? (badge ? 112 : 88) : 0;
    const tx = pad + (icon ? box + 24 : 0);
    W = Math.ceil(tx + Math.max(nw, tgw) + pad);
    H = Math.ceil(Math.max(box, NS + (tag ? 34 : 0)) + 2 * pad);
    const cy = H / 2;
    body =
      (badge
        ? `<circle cx="${pad + box / 2}" cy="${cy}" r="${box / 2}" fill="${c}"/>` +
          draw(pad + box * 0.22, cy - box * 0.28, box * 0.56, inkOn(c))
        : draw(pad, cy - box / 2, box, c)) + text(tx, cy + (tag ? -2 : NS * 0.35), "start");
  }
  const bg = o.bg === "white" ? "#ffffff" : o.bg === "color" ? colorOf(o.color, "#2b4c7e") : "";
  if (o.bg === "color")
    body = body
      .replaceAll(`fill="${ink}"`, `fill="${inkOn(bg)}"`)
      .replaceAll(`fill="${c}" text-anchor`, `fill="${inkOn(bg)}" text-anchor`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${family}">${bg ? `<rect width="${W}" height="${H}" fill="${bg}"/>` : ""}${body}</svg>`;
  return o.font === "serif" ? svg : withFont(svg);
}

const def: ToolDef<null, string, Opt> = {
  id: "logo-maker-text-icon",
  name: "Logo Maker (text + icon)",
  category: "Design",
  template: "generator",
  keywords: ["logo maker", "make a logo", "text logo", "icon logo", "brand logo", "simple logo generator"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Make a simple logo from a name, a tagline and one of 2,000+ Lucide icons (found by a word like coffee or leaf), beside, above or in a round badge. Save a sharp PNG or an SVG, with a transparent, white or brand-colour background.",
  options: {
    defaults: {
      name: "Leafline",
      tagline: "Organic grocers",
      icon: "leaf",
      layout: "left",
      color: "#15803d",
      ink: "#1f1f21",
      bg: "none",
      font: "sans",
    },
    fields: [
      { key: "name", label: "Name", type: "text" },
      { key: "tagline", label: "Tagline", type: "text" },
      { key: "icon", label: "Icon (a word: coffee, rocket, home; empty for none)", type: "text" },
      {
        key: "layout",
        label: "Layout",
        type: "segmented",
        choices: [
          ["left", "Icon left"],
          ["above", "Icon above"],
          ["badge", "Badge"],
        ],
      },
      { key: "color", label: "Brand colour", type: "color" },
      { key: "ink", label: "Name colour", type: "color" },
      {
        key: "bg",
        label: "Background",
        type: "segmented",
        choices: [
          ["none", "None"],
          ["white", "White"],
          ["color", "Brand colour"],
        ],
      },
      {
        key: "font",
        label: "Lettering",
        type: "segmented",
        choices: [
          ["sans", "Modern"],
          ["serif", "Classic"],
        ],
      },
    ],
  },
  image: { name: "logo", scale: 4 },
  run: async (_, o) => logo(o),
  examples: [
    {
      name: "leaf logo",
      input: null,
      expect: (s) => s.includes("Leafline") && s.includes("<g transform") && s.includes("Organic grocers"),
    },
    {
      name: "edge: badge on brand colour, no tagline",
      input: null,
      opts: { layout: "badge", bg: "color", tagline: "" },
      expect: (s) => s.includes("<circle") && !s.includes("Organic"),
    },
    { name: "invalid: unknown icon", input: null, opts: { icon: "zzqqxx" }, error: "No icon matches" },
  ],
};
export default def;
