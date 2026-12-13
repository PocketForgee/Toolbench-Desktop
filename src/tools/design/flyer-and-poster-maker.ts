import { ToolError } from "../../core/types";
import { colorOf, PRINT_FIELDS, str, textH, type Align, type Design, type El } from "../_lib/design";
import { inkOn } from "../_lib/graphic";
import { makerTool } from "../_lib/maker";

type Opt = {
  headline: string;
  sub: string;
  body: string;
  details: string;
  cta: string;
  contact: string;
  style: string;
  color: string;
  size: string;
  print: string;
};

const SIZES: Record<string, [number, number]> = {
  a4: [210, 297],
  a3: [297, 420],
  letter: [215.9, 279.4],
  a5: [148, 210],
};

export function flyer(o: Opt): Design {
  const [W, H] = Object.hasOwn(SIZES, String(o.size)) ? SIZES[String(o.size)]! : SIZES.a4!;
  const k = W / 210; // text grows with the page
  const c = colorOf(o.color, "#c2410c");
  const on = inkOn(c);
  const headline = str(o.headline, 120);
  if (!headline) throw new ToolError("Add a headline.");
  const m = 18 * k;
  const tw = W - 2 * m;
  const center = o.style === "center";
  const align: Align = center ? "center" : "left";
  const els: El[] = [];
  let y: number;
  const put = (e: Omit<Extract<El, { t: "text" }>, "t" | "y" | "x" | "w">, gap: number) => {
    if (!e.text) return;
    const el = { t: "text" as const, x: m, w: tw, y, align, ...e };
    els.push(el);
    y += textH(el) + gap * k;
  };
  if (o.style === "block") {
    const top = H * 0.4;
    els.push({ t: "rect", x: 0, y: 0, w: W, h: top, fill: c });
    y = 0;
    const head: El[] = [];
    const mark = els.length;
    put({ text: headline, size: 44 * k, bold: true, color: on, max: 3 }, 5);
    put({ text: str(o.sub, 200), size: 16 * k, color: on, max: 3 }, 0);
    head.push(...els.splice(mark));
    const shift = (top - y) / 2;
    els.push(...head.map((e) => ({ ...e, y: e.y + shift })));
    y = top + 14 * k;
  } else {
    if (center) els.push({ t: "rect", x: 0, y: 0, w: W, h: 8 * k, fill: c });
    else els.push({ t: "rect", x: 0, y: 0, w: 8 * k, h: H, fill: c });
    y = 30 * k;
    put({ text: headline, size: 44 * k, bold: true, color: c, max: 3 }, 6);
    put({ text: str(o.sub, 200), size: 16 * k, color: "#3b3746", max: 3 }, 12);
  }
  const bullets = str(o.body, 1500)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => (center || /^[-•*]/.test(l) ? l.replace(/^[-*]\s*/, "• ") : `• ${l}`))
    .join("\n");
  put({ text: bullets, size: 14 * k, color: "#2b2838", max: 12 }, 10);
  put({ text: str(o.details, 400), size: 14 * k, bold: true, color: "#2b2838", max: 5 }, 10);
  // The call to action sits in a box near the bottom, with the contact line under it.
  const cta = str(o.cta, 80);
  const contact = str(o.contact, 200);
  const bottom = H - m - (contact ? 8 * k : 0);
  if (cta) {
    const bh = 18 * k;
    const bw = center ? tw * 0.7 : tw;
    const bx = center ? (W - bw) / 2 : m;
    els.push({ t: "rect", x: bx, y: bottom - bh, w: bw, h: bh, fill: c, r: 3 * k });
    els.push({
      t: "text",
      x: bx + 4,
      y: bottom - bh + (bh - 18 * k * 1.32 * (25.4 / 72)) / 2,
      w: bw - 8,
      text: cta,
      size: 18 * k,
      bold: true,
      color: on,
      align: "center",
      max: 1,
    });
  }
  if (contact)
    els.push({
      t: "text",
      x: m,
      y: H - m - 5 * k,
      w: tw,
      text: contact,
      size: 10 * k,
      color: "#5d5869",
      align,
      max: 1,
    });
  return { w: W, h: H, bg: "#ffffff", els };
}

export default makerTool<Opt>({
  id: "flyer-and-poster-maker",
  name: "Flyer & Poster Maker",
  category: "Design",
  keywords: ["flyer maker", "poster maker", "event poster", "sale flyer", "printable poster", "notice board poster"],
  about:
    "Make a flyer or poster from a headline, a few lines, the when and where and a call to action, in three layouts at A5, A4, A3 or Letter. Text scales with the paper. Save a print PDF with bleed, or a PNG to share.",
  options: {
    defaults: {
      headline: "Weekend Book Sale",
      sub: "Over 2,000 second-hand books, from ₹50",
      body: "Fiction, comics and children's books\nTextbooks for classes 6 to 12\nBring your old books to swap",
      details: "Sat 16 & Sun 17 January · 10 am to 6 pm\nCommunity Hall, Sector 4",
      cta: "Entry free · All welcome",
      contact: "Organised by Readers' Club · readersclub.in",
      style: "block",
      color: "#c2410c",
      size: "a4",
      print: "plain",
    },
    fields: [
      { key: "headline", label: "Headline", type: "text" },
      { key: "sub", label: "Subheading", type: "text" },
      { key: "body", label: "Points, one per line", type: "text", multiline: true },
      { key: "details", label: "When and where", type: "text", multiline: true },
      { key: "cta", label: "Call to action", type: "text" },
      { key: "contact", label: "Contact line", type: "text" },
      {
        key: "style",
        label: "Layout",
        type: "segmented",
        choices: [
          ["block", "Block"],
          ["side", "Side bar"],
          ["center", "Centred"],
        ],
      },
      { key: "color", label: "Colour", type: "color" },
      {
        key: "size",
        label: "Paper",
        type: "segmented",
        choices: [
          ["a5", "A5"],
          ["a4", "A4"],
          ["a3", "A3"],
          ["letter", "Letter"],
        ],
      },
      ...PRINT_FIELDS.map((f) => ({ ...f, choices: f.choices.filter(([v]) => v !== "sheet") })),
    ],
  },
  designs: (o) => [flyer(o)],
  file: (o) => str(o.headline, 60),
  scale: 2,
  examples: [
    {
      name: "book sale",
      input: null,
      expect: (s) => s.includes("Weekend Book Sale") && s.includes("• Textbooks for classes 6 to 12"),
    },
    {
      name: "edge: A3 centred",
      input: null,
      opts: { size: "a3", style: "center" },
      expect: (s) => s.includes('width="297mm"'),
    },
    { name: "invalid: no headline", input: null, opts: { headline: "  " }, error: "headline" },
  ],
});
